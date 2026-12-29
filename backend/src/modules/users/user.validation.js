import { z } from 'zod';

export const updateUserSchema = {
    body: z.object({
        name: z.string().min(2).optional(),
        avatar: z.string().optional(),
        dutyStatus: z.enum(['on_duty', 'away']).optional(),
        preferences: z.object({
            theme: z.enum(['light', 'dark']).optional(),
            notifications: z.boolean().optional()
        }).optional()
    })
};

export const updateDutyStatusSchema = {
    body: z.object({
        dutyStatus: z.enum(['on_duty', 'away'])
    })
};