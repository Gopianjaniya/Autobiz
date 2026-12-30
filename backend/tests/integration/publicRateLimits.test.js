import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../../src/app.js';
import { env } from '../../src/config/env.js';

let server;
let baseUrl;

const uniqueIp = () => {
    const n = Math.floor(Math.random() * 200) + 1;
    return `203.0.${Math.floor(Math.random() * 200) + 1}.${n}`;
};

describe('Strict rate limits on public endpoints', () => {
    before(async () => {
        if (mongoose.connection.readyState === 0) {
            await mongoose.connect(env.MONGODB_URI);
        }
        const app = createApp();
        server = http.createServer(app);
        await new Promise((resolve) => server.listen(0, resolve));
        baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
    });

    after(async () => {
        if (server) await new Promise((resolve) => server.close(resolve));
        if (mongoose.connection.readyState === 1) await mongoose.disconnect();
    });

    it('rate limiters are wired on public storefront, enquiry, password-reset and invitation routes', async () => {
        const { readFileSync } = await import('node:fs');
        const { fileURLToPath } = await import('node:url');
        const path = await import('node:path');
        const dir = path.dirname(fileURLToPath(import.meta.url));
        const root = path.resolve(dir, '../..');

        const store = readFileSync(path.join(root, 'src/modules/store/store.routes.js'), 'utf8');
        assert.match(store, /enquiries',\s*publicLeadRateLimiter/);
        assert.match(store, /whatsapp-lead',\s*publicLeadRateLimiter/);

        const enquiry = readFileSync(path.join(root, 'src/modules/enquiries/enquiry.routes.js'), 'utf8');
        assert.match(enquiry, /public\/:workspaceId',\s*publicLeadRateLimiter/);

        const auth = readFileSync(path.join(root, 'src/modules/auth/auth.routes.js'), 'utf8');
        assert.match(auth, /forgot-password',\s*passwordResetRateLimiter/);
        assert.match(auth, /reset-password',\s*passwordResetRateLimiter/);

        const invite = readFileSync(path.join(root, 'src/modules/invitations/invitation.routes.js'), 'utf8');
        assert.match(invite, /'\/verify',\s*invitationRateLimiter/);
        assert.match(invite, /'\/accept-register',\s*invitationRateLimiter/);
    });

    it('forgot-password returns 429 after exceeding the strict limit (5 per 15 min)', async () => {
        const ip = uniqueIp();
        let lastStatus = 0;
        for (let i = 0; i < 8; i += 1) {
            const res = await fetch(`${baseUrl}/auth/forgot-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
                body: JSON.stringify({ email: 'ratelimit@nowhere.autobiz.test' })
            });
            lastStatus = res.status;
            if (lastStatus === 429) break;
        }
        assert.strictEqual(lastStatus, 429, 'forgot-password must be rate limited');
    });

    it('public store whatsapp-lead is rate limited', async () => {
        const ip = uniqueIp();
        let lastStatus = 0;
        for (let i = 0; i < 14; i += 1) {
            const res = await fetch(`${baseUrl}/store/no-such-store-xyz/whatsapp-lead`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
                body: JSON.stringify({ phone: '9999999999' })
            });
            lastStatus = res.status;
            if (lastStatus === 429) break;
        }
        assert.strictEqual(lastStatus, 429, 'store whatsapp-lead must be rate limited');
    });
});