import { z } from 'zod';

export const createWorkflowSchema = {
    body: z.object({
        title: z.string().min(2, 'Title is required'),
        description: z.string().optional(),
        nodes: z.array(z.any()).optional(),
        edges: z.array(z.any()).optional()
    })
};

export const updateWorkflowSchema = {
    body: z.object({
        title: z.string().min(2).optional(),
        description: z.string().optional(),
        status: z.enum(['draft', 'active', 'paused', 'archived']).optional(),
        nodes: z.array(z.any()).optional(),
        edges: z.array(z.any()).optional()
    })
};