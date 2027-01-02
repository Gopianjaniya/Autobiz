import { z } from 'zod';

// Registration type is derived server-side (owner self-signup only).
// .strict() rejects/strips `role` & other unknown keys so a client can never
// escalate its own role (e.g. role: 'admin') through the registration body.
export const registerSchema = {
    body: z.object({
        name: z.string().min(2, 'Name must be at least 2 characters'),
        email: z.string().email('Invalid email address'),
        password: z.string().min(6, 'Password must be at least 6 characters'),
        phone: z.string().optional(),
        onboardingType: z.enum(['owner']).optional()
    }).strict()
};

export const loginSchema = {
    body: z.object({
        email: z.string().email('Invalid email address'),
        password: z.string().min(1, 'Password is required')
    })
};

export const forgotPasswordSchema = {
    body: z.object({
        email: z.string().email('Invalid email address')
    })
};

export const resetPasswordSchema = {
    body: z.object({
        token: z.string().min(1, 'Token is required'),
        password: z.string().min(6, 'Password must be at least 6 characters')
    })
};