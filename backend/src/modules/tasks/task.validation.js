import { z } from 'zod';

export const createTaskSchema = {
    body: z.object({
        title: z.string().min(2, 'Title is required'),
        description: z.string().optional(),
        department: z.enum(['Sales', 'Support', 'Delivery', 'Operations', 'General', 'Others']).optional(),
        assignedTo: z.string().nullable().optional(),
        priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
        status: z.enum(['todo', 'pending', 'in_progress', 'review', 'done', 'completed']).optional(),
        dueDate: z.string().optional()
    })
};