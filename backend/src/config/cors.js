import { env } from './env.js';

const DEV_FALLBACK_ORIGINS = [
    'http://localhost:5173',
    'http://localhost:3000',
    'http://127.0.0.1:5173',
    'http://192.168.29.29:5173'
];

function normalizeOrigin(origin) {
    return String(origin || '').trim().replace(/\/+$/, '');
}

export const corsOptions = {
    origin: (origin, callback) => {
        // Allow requests with no origin (mobile apps, curl, Postman, server-to-server webhooks)
        if (!origin) return callback(null, true);

        const isProd = (process.env.NODE_ENV || env.NODE_ENV) === 'production';
        const envOrigins = (process.env.CORS_ORIGIN || env.CORS_ORIGIN || '')
            .split(',')
            .map(normalizeOrigin)
            .filter(Boolean);

        const allowed = isProd
            ? envOrigins
            : [...new Set([...envOrigins, ...DEV_FALLBACK_ORIGINS])];

        if (!isProd || allowed.includes(normalizeOrigin(origin))) {
            return callback(null, true);
        }

        return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Workspace-Id', 'X-Request-Id', 'X-CSRF-Token']
};