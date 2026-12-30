import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../../src/app.js';
import { env } from '../../src/config/env.js';
import { User } from '../../src/modules/users/user.model.js';
import { emailProvider } from '../../src/integrations/email.provider.js';
import { comparePassword } from '../../src/security/password.js';

let server;
let baseUrl;
const sentEmails = [];
const originalSendEmail = emailProvider.sendEmail;

const api = (path, options = {}) =>
  fetch(`${baseUrl}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

describe('Password reset flow', () => {
  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

    emailProvider.sendEmail = async (payload) => {
      sentEmails.push(payload);
      return { success: true, simulated: true };
    };
  });

  after(async () => {
    emailProvider.sendEmail = originalSendEmail;
    if (server) await new Promise((resolve) => server.close(resolve));
    if (mongoose.connection.readyState === 1) {
      await User.deleteMany({ email: /@reset\.autobiz\.test$/ });
      await mongoose.disconnect();
    }
  });

  it('forgot-password returns 200 for unknown email without revealing existence and sends no email', async () => {
    sentEmails.length = 0;
    const res = await api('/auth/forgot-password', {
      method: 'POST',
      body: { email: 'no-such-user-xyz@reset.autobiz.test' },
    });
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.status, 'success');
    assert.strictEqual(sentEmails.length, 0);
  });

  it('forgot-password sends hashed single-use token; reset works once and old password stops working', async () => {
    sentEmails.length = 0;
    const email = `reset.user.${Date.now()}@reset.autobiz.test`;
    const user = await User.create({
      name: 'Reset User',
      email,
      password: 'oldpassword123',
      role: 'owner',
    });

    const forgot = await api('/auth/forgot-password', {
      method: 'POST',
      headers: { 'X-Forwarded-For': '198.51.100.1' },
      body: { email },
    });
    assert.strictEqual(forgot.status, 200);
    assert.strictEqual(sentEmails.length, 1);

    const mail = sentEmails[0];
    const match = mail.text.match(/token=([a-f0-9]+)/i);
    assert.ok(match, 'reset email must contain reset token link');
    const rawToken = match[1];

    // DB must store a hash, not the raw token
    const stored = await User.findById(user._id).select('+passwordResetToken');
    assert.ok(stored.passwordResetToken);
    assert.notStrictEqual(stored.passwordResetToken, rawToken);
    assert.ok(stored.passwordResetExpires > new Date());

    // Wrong token rejected
    const badReset = await api('/auth/reset-password', {
      method: 'POST',
      headers: { 'X-Forwarded-For': '198.51.100.2' },
      body: {
        token: 'deadbeefdeadbeefdeadbeefdeadbeef',
        password: 'newpassword123',
      },
    });
    assert.strictEqual(badReset.status, 400);

    // Valid reset succeeds
    const okReset = await api('/auth/reset-password', {
      method: 'POST',
      headers: { 'X-Forwarded-For': '198.51.100.3' },
      body: { token: rawToken, password: 'newpassword123' },
    });
    assert.strictEqual(okReset.status, 200);

    const fresh = await User.findById(user._id).select('+password');
    assert.strictEqual(
      await comparePassword('newpassword123', fresh.password),
      true,
    );
    assert.strictEqual(fresh.passwordResetToken, undefined);
    assert.strictEqual(fresh.passwordResetExpires, undefined);

    // Single use: reusing the same token fails
    const reuse = await api('/auth/reset-password', {
      method: 'POST',
      headers: { 'X-Forwarded-For': '198.51.100.4' },
      body: { token: rawToken, password: 'anotherpassword123' },
    });
    assert.strictEqual(reuse.status, 400);
  });

  it('expired reset token is rejected', async () => {
    const email = `expired.user.${Date.now()}@reset.autobiz.test`;
    await User.create({
      name: 'Expired User',
      email,
      password: 'oldpassword123',
      role: 'owner',
    });

    sentEmails.length = 0;
    await api('/auth/forgot-password', {
      method: 'POST',
      headers: { 'X-Forwarded-For': '198.51.100.77' },
      body: { email },
    });
    const rawToken = sentEmails[0].text.match(/token=([a-f0-9]+)/i)[1];

    await User.updateOne(
      { email },
      { $set: { passwordResetExpires: new Date(Date.now() - 60000) } },
    );

    const res = await api('/auth/reset-password', {
      method: 'POST',
      headers: { 'X-Forwarded-For': '198.51.100.5' },
      body: { token: rawToken, password: 'newpassword123' },
    });
    assert.strictEqual(res.status, 400);
  });

  it('verify-email does not pretend to succeed (returns 501)', async () => {
    const res = await api('/auth/verify-email?token=anything');
    assert.strictEqual(res.status, 501);
    const body = await res.json();
    assert.strictEqual(body.status, 'fail');
  });
});
