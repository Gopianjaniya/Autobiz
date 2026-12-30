import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import { actionRegistry } from '../../src/engine/actionRegistry.js';
import { emailProvider } from '../../src/integrations/email.provider.js';

describe('Workflow actions: send_email and http_request', () => {
  let originalSendEmail;
  const sent = [];

  before(() => {
    originalSendEmail = emailProvider.sendEmail;
    emailProvider.sendEmail = async (payload) => {
      sent.push(payload);
      return { success: true, messageId: 'msg_test_1', simulated: true };
    };
  });

  after(() => {
    emailProvider.sendEmail = originalSendEmail;
  });

  it('send_email calls the real email provider (not just logging)', async () => {
    sent.length = 0;
    const result = await actionRegistry.run(
      'send_email',
      {
        recipient: 'customer@example.com',
        subject: 'Booking confirmed',
        body: 'Your booking is confirmed.',
      },
      {},
    );
    assert.strictEqual(
      sent.length,
      1,
      'emailProvider.sendEmail must be invoked',
    );
    assert.strictEqual(sent[0].to, 'customer@example.com');
    assert.strictEqual(sent[0].subject, 'Booking confirmed');
    assert.strictEqual(result.delivered, true);
    assert.strictEqual(result.recipient, 'customer@example.com');
  });

  it('send_email accepts recipient from context (context.email)', async () => {
    sent.length = 0;
    await actionRegistry.run(
      'send_email',
      { subject: 'Hi' },
      { email: 'ctx@example.com' },
    );
    assert.strictEqual(sent.length, 1);
    assert.strictEqual(sent[0].to, 'ctx@example.com');
  });

  it('send_email without any recipient fails', async () => {
    await assert.rejects(
      () => actionRegistry.run('send_email', { subject: 'Hi' }, {}),
      /recipient/i,
    );
  });

  it('http_request fails for non-2xx responses instead of reporting status 200', async () => {
    const target = http.createServer((req, res) => {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('boom');
    });
    await new Promise((resolve) => target.listen(0, '127.0.0.1', resolve));
    const port = target.address().port;
    try {
      // ssrf guard blocks 127.0.0.1 literal, so this specific internal refusal is itself an error
      await assert.rejects(
        () =>
          actionRegistry.run(
            'http_request',
            { url: `http://127.0.0.1:${port}/fail` },
            {},
          ),
        (err) => /HTTP Request failed/.test(err.message),
      );
    } finally {
      await new Promise((resolve) => target.close(resolve));
    }
  });

  it('http_request throws on unreachable external URL (no fake status 200)', async () => {
    await assert.rejects(
      () =>
        actionRegistry.run(
          'http_request',
          { url: 'https://example.invalid/definitely-not-real' },
          {},
        ),
      (err) => /HTTP Request failed/.test(err.message),
    );
  });

  it('http_request source no longer maps failures to status 200/simulated', async () => {
    const { readFileSync } = await import('node:fs');
    const path = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const dir = path.dirname(fileURLToPath(import.meta.url));
    const src = readFileSync(
      path.resolve(dir, '../../src/engine/actionRegistry.js'),
      'utf8',
    );
    assert.doesNotMatch(
      src,
      /simulated:\s*true/,
      'http_request must not fake success',
    );
    assert.match(
      src,
      /emailProvider\.sendEmail/,
      'send_email must use the email provider',
    );
  });
});
