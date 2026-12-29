import { z } from 'zod';

export const chatCompletionSchema = {
    body: z.object({
        prompt: z.string().min(1, 'Prompt cannot be empty').max(2000),
        model: z.string().optional(),
        context: z.record(z.any()).optional()
    })
};

export const suggestNodesSchema = {
    body: z.object({
        goal: z.string().trim().min(1, 'Goal is required').max(1000)
    })
};
