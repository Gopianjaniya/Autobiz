import crypto from 'crypto';
import { env } from '../../config/env.js';

/**
 * Verifies Meta X-Hub-Signature-256 header when META_APP_SECRET is configured.
 * - Dev/test: if META_APP_SECRET is empty, validation is skipped (webhooks work locally).
 * - Production: if META_APP_SECRET is empty, verification fails closed (reject unsigned webhooks).
 */
export function verifyMetaWebhookSignature(req) {
    const appSecret = (process.env.META_APP_SECRET || env.META_APP_SECRET || '').trim();
    if (!appSecret) {
        const isProd = (process.env.NODE_ENV || env.NODE_ENV) === 'production';
        return !isProd;
    }

    const header = String(req.headers?.['x-hub-signature-256'] || '');
    if (!header.startsWith('sha256=')) {
        return false;
    }

    const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
    const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;

    const actualBuf = Buffer.from(header);
    const expectedBuf = Buffer.from(expected);
    if (actualBuf.length !== expectedBuf.length) {
        return false;
    }

    return crypto.timingSafeEqual(actualBuf, expectedBuf);
}
