import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Capture whether NODE_ENV was explicitly provided by the process environment (not .env)
const NODE_ENV_FROM_ENVIRONMENT = Boolean((process.env.NODE_ENV || '').trim());
const HOSTED_FROM_ENVIRONMENT = Boolean(
    (process.env.RENDER || process.env.RENDER_EXTERNAL_URL || process.env.PORT || process.env.DYNO || process.env.K_SERVICE || process.env.WEBSITE_INSTANCE_ID || process.env.REFUSE_DEFAULT_NODE_ENV)
);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
export const nodeEnvWasExplicit = NODE_ENV_FROM_ENVIRONMENT;
export const hostedEnvDetected = HOSTED_FROM_ENVIRONMENT;

const DEFAULT_JWT_SECRET = 'flowmind-default-jwt-secret-key-32-chars-min';
const DEFAULT_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

/**
 * Validates that production deployments never run with missing or hardcoded secrets.
 * Throws an Error (fail-fast at startup) for invalid production configuration.
 */
export function validateEnv(rawEnv = process.env) {
    const nodeEnv = rawEnv.NODE_ENV || 'development';
    if (nodeEnv !== 'production') {
        return;
    }

    const jwtSecret = rawEnv.JWT_SECRET || '';
    if (!jwtSecret || jwtSecret === DEFAULT_JWT_SECRET || jwtSecret.length < 32) {
        throw new Error(
            'Production config error: JWT_SECRET must be set to a unique value of at least 32 characters (default secret refused).'
        );
    }

    const encryptionKey = rawEnv.ENCRYPTION_KEY || '';
    if (
        !encryptionKey ||
        encryptionKey === DEFAULT_ENCRYPTION_KEY ||
        !/^[0-9a-fA-F]{64}$/.test(encryptionKey)
    ) {
        throw new Error(
            'Production config error: ENCRYPTION_KEY must be set to a unique 64-character hex string (default key refused).'
        );
    }

    const corsOrigin = (rawEnv.CORS_ORIGIN || '').trim();
    if (!corsOrigin) {
        throw new Error('Production config error: CORS_ORIGIN is required in production.');
    }

    const frontendUrl = (rawEnv.FRONTEND_URL || '').trim();
    if (!frontendUrl) {
        throw new Error('Production config error: FRONTEND_URL is required in production.');
    }
}

export const env = {
    NODE_ENV: process.env.NODE_ENV || 'development',
    PORT: parseInt(process.env.PORT || '5000', 10),
    MONGODB_URI: process.env.MONGODB_URI || 'mongodb://localhost:27017/flowmind',
    REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',
    JWT_SECRET: process.env.JWT_SECRET || DEFAULT_JWT_SECRET,
    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
    CORS_ORIGIN: process.env.CORS_ORIGIN || 'http://localhost:5173',
    FRONTEND_URL: process.env.FRONTEND_URL || 'https://autobiz.ai',
    META_WEBHOOK_VERIFY_TOKEN: process.env.META_WEBHOOK_VERIFY_TOKEN || '',
    META_APP_SECRET: process.env.META_APP_SECRET || '',
    WHATSAPP_TOKEN: process.env.WHATSAPP_TOKEN || '',
    WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
    WHATSAPP_VERIFY_TOKEN: process.env.WHATSAPP_VERIFY_TOKEN || '',
    // Public base URL of this API server (used for story image URLs sent to Meta Graph API)
    SERVER_BASE_URL: process.env.SERVER_BASE_URL || process.env.RENDER_EXTERNAL_URL || '',
    ENCRYPTION_KEY: process.env.ENCRYPTION_KEY || DEFAULT_ENCRYPTION_KEY,
    AI_PROVIDER: (process.env.AI_PROVIDER || 'gemini').toLowerCase(),
    GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
    GEMINI_MODEL: process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite-preview',
    AI_DAILY_LIMIT_PER_WORKSPACE: parseInt(process.env.AI_DAILY_LIMIT_PER_WORKSPACE || '50', 10),
    OPENAI_API_KEY: process.env.OPENAI_API_KEY || '',
    CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME || '',
    CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY || '',
    CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET || '',
    RESEND_API_KEY: process.env.RESEND_API_KEY || '',
    SMTP: {
        HOST: process.env.SMTP_HOST || 'smtp.mailtrap.io',
        PORT: parseInt(process.env.SMTP_PORT || '2525', 10),
        USER: process.env.SMTP_USER || '',
        PASS: process.env.SMTP_PASS || '',
        FROM: process.env.FROM_EMAIL || 'noreply@autobiz.ai'
    }
};

// Fail fast on invalid production secret configuration (dev/test unaffected)
validateEnv(process.env);

/**
 * Resolves a clean customer-facing storefront URL from FRONTEND_URL,
 * never leaking local LAN IPs (192.168.x.x) into DMs or customer links.
 */
export function getPublicFrontendUrl() {
    const raw = (process.env.FRONTEND_URL || env.FRONTEND_URL || '').trim().replace(/\/$/, '');
    if (!raw || /^https?:\/\/192\.168\.\d+\.\d+(?::\d+)?/i.test(raw)) {
        return 'https://autobiz.ai';
    }
    return raw;
}