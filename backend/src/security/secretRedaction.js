const SENSITIVE_KEYS = [
    'password',
    'token',
    'secret',
    'authorization',
    'apiKey',
    'api_key',
    'accessToken',
    'access_token',
    'refreshToken',
    'privateKey'
];

export const redactSecrets = (obj) => {
    if (!obj || typeof obj !== 'object') return obj;

    if (Array.isArray(obj)) {
        return obj.map(redactSecrets);
    }

    const clean = {};
    for (const [key, value] of Object.entries(obj)) {
        if (SENSITIVE_KEYS.some((sensitive) => key.toLowerCase().includes(sensitive.toLowerCase()))) {
            clean[key] = '[REDACTED]';
        } else if (typeof value === 'object' && value !== null) {
            clean[key] = redactSecrets(value);
        } else {
            clean[key] = value;
        }
    }

    return clean;
};