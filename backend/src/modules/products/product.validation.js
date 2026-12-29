import { z } from 'zod';

const coerceBoolean = z.preprocess(
    (val) => (val === 'true' ? true : val === 'false' ? false : val === '' ? undefined : val),
    z.boolean()
);

const productBodySchema = z.object({
    name: z.string().trim().min(1, 'Product name is required').max(160),
    description: z.string().trim().max(1000).optional().default(''),
    price: z.coerce.number().min(0, 'Price must be a positive number'),
    currency: z.string().trim().max(5).optional().default('INR'),
    category: z.string().trim().max(80).optional().default('General'),
    imageUrl: z.string().trim().max(2048).optional().default(''),
    stockStatus: z.enum(['in_stock', 'out_of_stock', 'preorder']).optional().default('in_stock'),
    isAvailable: coerceBoolean.optional().default(true),
    includeInAutoStory: coerceBoolean.optional().default(true)
});

export const createProductSchema = {
    body: productBodySchema.extend({
        postStoryNow: coerceBoolean.optional().default(false)
    })
};

export const updateProductSchema = {
    body: productBodySchema.partial()
};

export const productIdParamsSchema = {
    params: z.object({
        id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid product id')
    })
};

export const aiDescribeProductSchema = {
    body: z.object({
        name: z.string().trim().min(1, 'Product name is required').max(160),
        category: z.string().trim().max(80).optional().default('General'),
        price: z.coerce.number().min(0).optional(),
        keywords: z.string().trim().max(240).optional().default('')
    })
};
