import { AppError } from '../utils/AppError.js';

const AI_ALLOWED_HOSTS = new Set([
    'generativelanguage.googleapis.com',
    'api.openai.com'
]);

export const safeFetch = async(url, options = {}) => {
    const parsedUrl = new URL(url);

    // Prevent SSRF: block local loopback, link-local, and private RFC1918 IPs in production
    const hostname = parsedUrl.hostname.toLowerCase();
    const forbiddenHosts = ['localhost', '127.0.0.1', '0.0.0.0', '169.254.169.254'];

    if (!AI_ALLOWED_HOSTS.has(hostname) && process.env.NODE_ENV === 'production' && (forbiddenHosts.includes(hostname) || hostname.startsWith('10.') || hostname.startsWith('192.168.'))) {
        throw new AppError('SSRF protection: Request to private network rejected', 400);
    }

    const timeoutMs = options.timeout || 10000;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
        const response = await fetch(url, {
            ...options,
            signal: controller.signal
        });
        clearTimeout(timeoutId);
        return response;
    } catch (error) {
        clearTimeout(timeoutId);
        throw new AppError(`Outbound HTTP request failed: ${error.message}`, 502);
    }
};
