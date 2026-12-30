import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { validateEnv } from '../../src/config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, '../..');

const VALID_JWT = 'a'.repeat(48);
const VALID_ENC = 'abcdef0123456789'.repeat(4); // 64 hex chars
const DEFAULT_ENC = '0123456789abcdef'.repeat(4);
const DEFAULT_JWT = 'flowmind-default-jwt-secret-key-32-chars-min';

const runProductionBoot = (extraEnv) => {
  // Boots the real env module in a fresh process with production mode.
  // The process must exit 0 when secrets are valid (module import succeeds),
  // or non-zero with the validation message when secrets are bad.
  const env = {
    ...process.env,
    NODE_ENV: 'production',
    JWT_SECRET: '',
    ENCRYPTION_KEY: '',
    ...extraEnv,
  };
  return spawnSync(
    process.execPath,
    ['--input-type=module', '-e', "await import('./src/config/env.js');"],
    { cwd: BACKEND_ROOT, env, encoding: 'utf8' },
  );
};

describe('Production secret validation (config/env.js)', () => {
  it('validateEnv accepts strong production secrets', () => {
    assert.doesNotThrow(() =>
      validateEnv({
        NODE_ENV: 'production',
        JWT_SECRET: VALID_JWT,
        ENCRYPTION_KEY: VALID_ENC,
        CORS_ORIGIN: 'https://app.example.com',
        FRONTEND_URL: 'https://app.example.com',
      }),
    );
  });

  it('validateEnv throws in production when CORS_ORIGIN is missing or empty', () => {
    for (const cors of [undefined, '', '   ']) {
      assert.throws(
        () =>
          validateEnv({
            NODE_ENV: 'production',
            JWT_SECRET: VALID_JWT,
            ENCRYPTION_KEY: VALID_ENC,
            FRONTEND_URL: 'https://app.example.com',
            CORS_ORIGIN: cors,
          }),
        /CORS_ORIGIN/,
      );
    }
  });

  it('validateEnv throws in production when FRONTEND_URL is missing or empty', () => {
    for (const front of [undefined, '', '  ']) {
      assert.throws(
        () =>
          validateEnv({
            NODE_ENV: 'production',
            JWT_SECRET: VALID_JWT,
            ENCRYPTION_KEY: VALID_ENC,
            CORS_ORIGIN: 'https://app.example.com',
            FRONTEND_URL: front,
          }),
        /FRONTEND_URL/,
      );
    }
  });

  it('development and test do not require CORS_ORIGIN / FRONTEND_URL', () => {
    assert.doesNotThrow(() => validateEnv({ NODE_ENV: 'development' }));
    assert.doesNotThrow(() => validateEnv({ NODE_ENV: 'test' }));
  });

  it('validateEnv throws in production when JWT_SECRET is missing', () => {
    assert.throws(
      () =>
        validateEnv({
          NODE_ENV: 'production',
          JWT_SECRET: '',
          ENCRYPTION_KEY: VALID_ENC,
        }),
      /JWT_SECRET/,
    );
  });

  it('validateEnv throws in production when JWT_SECRET is the hardcoded default', () => {
    assert.throws(
      () =>
        validateEnv({
          NODE_ENV: 'production',
          JWT_SECRET: DEFAULT_JWT,
          ENCRYPTION_KEY: VALID_ENC,
        }),
      /JWT_SECRET/,
    );
  });

  it('validateEnv throws in production when JWT_SECRET is shorter than 32 chars', () => {
    assert.throws(
      () =>
        validateEnv({
          NODE_ENV: 'production',
          JWT_SECRET: 'too-short-secret',
          ENCRYPTION_KEY: VALID_ENC,
        }),
      /JWT_SECRET/,
    );
  });

  it('validateEnv throws in production when ENCRYPTION_KEY is missing', () => {
    assert.throws(
      () =>
        validateEnv({
          NODE_ENV: 'production',
          JWT_SECRET: VALID_JWT,
          ENCRYPTION_KEY: '',
        }),
      /ENCRYPTION_KEY/,
    );
  });

  it('validateEnv throws in production when ENCRYPTION_KEY is the hardcoded default', () => {
    assert.throws(
      () =>
        validateEnv({
          NODE_ENV: 'production',
          JWT_SECRET: VALID_JWT,
          ENCRYPTION_KEY: DEFAULT_ENC,
        }),
      /ENCRYPTION_KEY/,
    );
  });

  it('validateEnv throws in production when ENCRYPTION_KEY is not 64 hex chars', () => {
    for (const bad of [
      'short',
      'z'.repeat(64),
      'a'.repeat(63),
      'a'.repeat(65),
    ]) {
      assert.throws(
        () =>
          validateEnv({
            NODE_ENV: 'production',
            JWT_SECRET: VALID_JWT,
            ENCRYPTION_KEY: bad,
          }),
        /ENCRYPTION_KEY/,
        `ENCRYPTION_KEY "${bad.slice(0, 12)}..." must be rejected`,
      );
    }
  });

  it('development and test keep working with missing/default secrets', () => {
    assert.doesNotThrow(() =>
      validateEnv({
        NODE_ENV: 'development',
        JWT_SECRET: '',
        ENCRYPTION_KEY: '',
      }),
    );
    assert.doesNotThrow(() =>
      validateEnv({
        NODE_ENV: 'development',
        JWT_SECRET: DEFAULT_JWT,
        ENCRYPTION_KEY: DEFAULT_ENC,
      }),
    );
    assert.doesNotThrow(() =>
      validateEnv({ NODE_ENV: 'test', JWT_SECRET: '', ENCRYPTION_KEY: '' }),
    );
  });

  it('production startup process refuses to start when secrets are missing', () => {
    const result = runProductionBoot({});
    assert.notEqual(result.status, 0, 'process must exit non-zero');
    assert.match(result.stderr, /JWT_SECRET|ENCRYPTION_KEY/);
  });

  it('production startup process refuses default or weak secrets', () => {
    const cases = [
      { JWT_SECRET: DEFAULT_JWT, ENCRYPTION_KEY: VALID_ENC },
      { JWT_SECRET: 'short', ENCRYPTION_KEY: VALID_ENC },
      { JWT_SECRET: VALID_JWT, ENCRYPTION_KEY: DEFAULT_ENC },
      { JWT_SECRET: VALID_JWT, ENCRYPTION_KEY: 'not-hex'.padEnd(64, 'x') },
    ];
    for (const extraEnv of cases) {
      const result = runProductionBoot(extraEnv);
      assert.notEqual(
        result.status,
        0,
        `production boot must fail for ${JSON.stringify({ ...extraEnv, JWT_SECRET: extraEnv.JWT_SECRET.slice(0, 8) })}`,
      );
    }
  });

  it('production startup process starts when valid secrets are provided', () => {
    const result = runProductionBoot({
      JWT_SECRET: VALID_JWT,
      ENCRYPTION_KEY: VALID_ENC,
      CORS_ORIGIN: 'https://app.example.com',
      FRONTEND_URL: 'https://app.example.com',
    });
    assert.equal(
      result.status,
      0,
      `process should import env.js cleanly, stderr: ${result.stderr}`,
    );
  });

  it('production startup process refuses to start without CORS_ORIGIN or FRONTEND_URL', () => {
    const missingCors = runProductionBoot({
      JWT_SECRET: VALID_JWT,
      ENCRYPTION_KEY: VALID_ENC,
      CORS_ORIGIN: '',
      FRONTEND_URL: 'https://app.example.com',
    });
    assert.notEqual(missingCors.status, 0);
    assert.match(missingCors.stderr, /CORS_ORIGIN/);

    const missingFront = runProductionBoot({
      JWT_SECRET: VALID_JWT,
      ENCRYPTION_KEY: VALID_ENC,
      CORS_ORIGIN: 'https://app.example.com',
      FRONTEND_URL: '',
    });
    assert.notEqual(missingFront.status, 0);
    assert.match(missingFront.stderr, /FRONTEND_URL/);
  });

  it('server refuses to start when hosted with NODE_ENV unset', () => {
    const env = {
      ...process.env,
      NODE_ENV: '',
      RENDER: 'true',
      REFUSE_DEFAULT_NODE_ENV: 'true',
      MONGODB_URI: 'mongodb://127.0.0.1:1/none',
    };
    delete env.NODE_ENV;
    const result = spawnSync(process.execPath, ['src/server.js'], {
      cwd: BACKEND_ROOT,
      env,
      encoding: 'utf8',
      timeout: 15000,
    });
    assert.notEqual(
      result.status,
      0,
      'server must exit non-zero without NODE_ENV',
    );
    assert.match(result.stderr + result.stdout, /NODE_ENV is not set/);
  });
});
