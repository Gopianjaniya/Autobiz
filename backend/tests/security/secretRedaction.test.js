import test from 'node:test';
import assert from 'node:assert';
import { redactSecrets } from '../../src/security/secretRedaction.js';

test('Secret Redaction masks sensitive keys', () => {
    const payload = {
        username: 'john_doe',
        password: 'supersecretpassword123',
        apiKey: 'sk-1234567890abcdef'
    };

    const clean = redactSecrets(payload);
    assert.strictEqual(clean.username, 'john_doe');
    assert.strictEqual(clean.password, '[REDACTED]');
    assert.strictEqual(clean.apiKey, '[REDACTED]');
});