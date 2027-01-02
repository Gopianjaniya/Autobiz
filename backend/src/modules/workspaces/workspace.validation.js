import { z } from 'zod';

export const createWorkspaceSchema = {
    body: z.object({
        name: z.string().min(2, 'Workspace name must be at least 2 characters')
    })
};

export const updateWorkspaceSchema = {
    body: z.object({
        name: z.string().min(2).optional(),
        // NOTE: 'plan' is intentionally NOT accepted here — plan changes never go through this API,
        // and in the service layer it is stripped before the DB update.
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
            whatsappNumber: z.string().max(20).optional(),
            whatsappPhoneNumberId: z.string().max(64).optional()
        }).optional()
    })
};