import { z } from 'zod';

export const createWorkspaceSchema = {
    body: z.object({
        name: z.string().min(2, 'Workspace name must be at least 2 characters')
    })
};

export const updateWorkspaceSchema = {
    body: z.object({
        name: z.string().min(2).optional(),
        plan: z.enum(['free', 'pro', 'enterprise']).optional(),
        settings: z.object({
            aiModel: z.string().optional(),
            executionLimitPerDay: z.number().optional(),
            retentionDays: z.number().optional()
        }).optional(),
        storeSettings: z.object({
            storeEnabled: z.boolean().optional(),
            tagline: z.string().max(160).optional(),
            location: z.string().max(120).optional(),
            logoUrl: z.string().max(2048).optional(),
            whatsappNumber: z.string().max(20).optional()
        }).optional()
    })
};