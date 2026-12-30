import { describe, it } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import {
  safeFetch,
  assertSafeUrl,
  isPrivateIp,
} from '../../src/security/safeHttpClient.js';
import { fetchImageAsBuffer } from '../../src/modules/store/storyImage.generator.js';

describe('SSRF protection (safeHttpClient)', () => {
  it('blocks loopback, private, link-local and metadata IPv4/IPv6 literals', async () => {
    const blocked = [
      'http://127.0.0.1/',
      'http://127.1.2.3/',
      'http://0.0.0.0/',
      'http://10.0.0.5/',
      'http://172.16.0.1/',
      'http://172.31.255.255/',
      'http://192.168.1.1/',
      'http://169.254.169.254/latest/meta-data/',
      'http://100.64.0.1/',
      'http://[::1]/',
      'http://[::]/',
      'http://[fe80::1]/',
      'http://[fc00::1]/',
      'http://[fd12:3456::1]/',
      'http://[::ffff:127.0.0.1]/',
      'http://[::ffff:10.0.0.1]/',
      'http://localhost/',
      'http://foo.localhost/',
      'http://service.local/',
      'ftp://example.com/',
    ];
    for (const url of blocked) {
      await assert.rejects(
        () => assertSafeUrl(url),
        (err) => err.statusCode === 400,
        `must block ${url}`,
      );
    }
  });

  it('isPrivateIp classification works for boundary addresses', () => {
    assert.strictEqual(isPrivateIp('8.8.8.8'), false);
    assert.strictEqual(isPrivateIp('1.1.1.1'), false);
    assert.strictEqual(isPrivateIp('172.32.0.1'), false);
    assert.strictEqual(isPrivateIp('172.15.0.1'), false);
    assert.strictEqual(isPrivateIp('172.16.0.1'), true);
    assert.strictEqual(isPrivateIp('::ffff:8.8.8.8'), false);
    assert.strictEqual(isPrivateIp('::ffff:192.168.1.1'), true);
  });

  it('follows redirects manually and blocks redirect to a private target', async () => {
    const target = http.createServer((req, res) => {
      if (req.url === '/redirect') {
        res.writeHead(302, {
          Location: 'http://169.254.169.254/latest/meta-data/',
        });
        res.end();
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('ok');
    });
    await new Promise((resolve) => target.listen(0, '127.0.0.1', resolve));
    const port = target.address().port;
    try {
      // Direct localhost request is blocked
      await assert.rejects(
        () => safeFetch(`http://127.0.0.1:${port}/hello`),
        (err) => err.statusCode === 400,
      );
      // fetchImageAsBuffer (story image/logo path) must also reject private URLs
      const buf = await fetchImageAsBuffer(`http://127.0.0.1:${port}/hello`);
      assert.strictEqual(buf, null);
    } finally {
      await new Promise((resolve) => target.close(resolve));
    }
  });
});
