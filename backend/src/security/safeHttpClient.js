import dns from 'node:dns/promises';
import net from 'node:net';
import { AppError } from '../utils/AppError.js';

const AI_ALLOWED_HOSTS = new Set([
  'generativelanguage.googleapis.com',
  'api.openai.com',
]);

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
  '0.0.0.0',
  '::',
  '::1',
]);

const MAX_REDIRECTS = 5;

const isIpLiteral = (hostname) => net.isIP(hostname) !== 0;

function isBlockedIPv4(ip) {
  const parts = ip.split('.').map((p) => parseInt(p, 10));
  if (
    parts.length !== 4 ||
    parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)
  )
    return true;
  const [a, b, c] = parts;

  if (a === 0) return true; // 0.0.0.0/8 "this network"
  if (a === 10) return true; // 10.0.0.0/8 private
  if (a === 127) return true; // loopback
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24 IETF
  if (a === 192 && b === 0 && c === 2) return true; // TEST-NET-1
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast + reserved + broadcast
  return false;
}

function isBlockedIPv6(ip) {
  const lower = ip.toLowerCase();
  if (lower === '::' || lower === '::1') return true;
  if (lower.startsWith('fe80') || lower.startsWith('fec0')) return true; // link-local
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // unique local
  if (lower.startsWith('ff')) return true; // multicast
  // IPv4-mapped (::ffff:a.b.c.d or ::ffff:7f00:1) / IPv4-compatible (::a.b.c.d)
  if (lower.startsWith('::ffff:')) {
    const tail = lower.slice(7);
    if (tail.includes('.')) return isBlockedIPv4(tail);
    const hex = tail.split(':');
    if (hex.length === 2) {
      const high = parseInt(hex[0], 16);
      const low = parseInt(hex[1], 16);
      if (Number.isFinite(high) && Number.isFinite(low)) {
        const v4 = [high >> 8, high & 0xff, low >> 8, low & 0xff].join('.');
        return isBlockedIPv4(v4);
      }
    }
    return true;
  }
  if (lower.startsWith('::')) {
    const tail = lower.slice(2);
    if (tail.includes('.')) return isBlockedIPv4(tail);
    return true;
  }
  // 6to4 (2002::/16) can embed arbitrary IPv4; block conservatively
  if (lower.startsWith('2002:')) return true;
  return false;
}

export function isPrivateIp(ip) {
  const family = net.isIP(ip);
  if (family === 4) return isBlockedIPv4(ip);
  if (family === 6) return isBlockedIPv6(ip);
  return true;
}

/**
 * Validates a URL for outbound requests.
 * Blocks private/loopback/link-local targets and hostnames that resolve to them.
 * Returns the parsed URL or throws AppError(400).
 */
export async function assertSafeUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new AppError('Invalid outbound URL', 400);
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new AppError(
      'SSRF protection: Only http/https URLs are allowed',
      400,
    );
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');

  if (AI_ALLOWED_HOSTS.has(hostname)) {
    return parsed;
  }

  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local')
  ) {
    throw new AppError(
      'SSRF protection: Request to private network rejected',
      400,
    );
  }

  if (isIpLiteral(hostname)) {
    if (isPrivateIp(hostname)) {
      throw new AppError(
        'SSRF protection: Request to private network rejected',
        400,
      );
    }
    return parsed;
  }

  // DNS resolution check: every resolved address must be public
  let records;
  try {
    records = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new AppError(
      'Outbound HTTP request failed: hostname could not be resolved',
      502,
    );
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw new AppError(
      'Outbound HTTP request failed: hostname could not be resolved',
      502,
    );
  }

  for (const rec of records) {
    if (isPrivateIp(rec.address)) {
      throw new AppError(
        'SSRF protection: Hostname resolves to a private network address',
        400,
      );
    }
  }

  return parsed;
}

export const safeFetch = async (url, options = {}) => {
  const timeoutMs = options.timeout || 10000;
  let currentUrl = url;
  let redirects = 0;

  while (true) {
    await assertSafeUrl(currentUrl);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    let response;

    try {
      response = await fetch(currentUrl, {
        ...options,
        redirect: 'manual',
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
    } catch (error) {
      clearTimeout(timeoutId);
      throw new AppError(`Outbound HTTP request failed: ${error.message}`, 502);
    }

    const location = response.headers?.get?.('location');
    if ([301, 302, 303, 307, 308].includes(response.status) && location) {
      redirects += 1;
      if (redirects > MAX_REDIRECTS) {
        throw new AppError(
          'Outbound HTTP request failed: too many redirects',
          502,
        );
      }
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }

    return response;
  }
};
