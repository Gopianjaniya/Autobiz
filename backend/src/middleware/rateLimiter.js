import rateLimit from 'express-rate-limit';
import { securityConfig } from '../config/security.js';

export const rateLimiter = rateLimit({
    windowMs: securityConfig.rateLimitWindowMs,
    max: securityConfig.rateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        status: 'fail',
        message: 'Too many requests from this IP, please try again after 15 minutes'
    }
});

export const authRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        status: 'fail',
        message: 'Too many login attempts. Please try again later.'
    }
});

// Strict limiter for password reset endpoints (max 5 requests per 15 min per IP)
export const passwordResetRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        status: 'fail',
        message: 'Too many password reset attempts. Please try again after 15 minutes.'
    }
});

// Strict limiter for public storefront enquiry / whatsapp-lead submissions
export const publicLeadRateLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        status: 'fail',
        message: 'Too many requests from this IP. Please try again after 10 minutes.'
    }
});

// Strict limiter for public invitation verification/acceptance endpoints
export const invitationRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        status: 'fail',
        message: 'Too many invitation attempts. Please try again after 15 minutes.'
    }
});