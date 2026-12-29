import mongoose from 'mongoose';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../config/logger.js';
import { cloudinaryService } from '../../config/cloudinary.js';
import { Product } from './product.model.js';
import { Workspace } from '../workspaces/workspace.model.js';
import { AutoStoryLog } from '../autostory/autoStory.model.js';
import { autoStoryService } from '../autostory/autoStory.service.js';
import { aiProvider } from '../../integrations/ai.provider.js';
import { aiPolicy } from '../ai/aiPolicy.js';

function triggerImmediateStoryPost(workspace, product) {
    const creds = workspace?.autoStorySettings?.metaCredentials || {};
    if (creds.status === 'error' && creds.encryptedPageAccessToken) {
        return 'token_expired';
    }
    const isConnected = creds.status === 'connected' && Boolean(creds.encryptedPageAccessToken);
    if (!isConnected) {
        return 'not_connected';
    }

    const postIg = workspace.autoStorySettings?.postToInstagram !== false;
    const postFb = workspace.autoStorySettings?.postToFacebook !== false;
    const platform = postIg && postFb ? 'both' : postIg ? 'instagram' : 'facebook';

    Promise.resolve(autoStoryService.postStoryNow(workspace._id, product._id, 'manual')).catch(async (err) => {
        logger.warn('AutoStory immediate publish failed after product creation', {
            workspaceId: String(workspace._id),
            productId: String(product._id),
            error: err?.message
        });
        try {
            await AutoStoryLog.create({
                workspaceId: workspace._id,
                productId: product._id,
                productName: product.name,
                platform,
                status: 'error',
                message: `Immediate story posting failed: ${err?.message || 'Unknown error'}`,
                imageUrl: product.imageUrl || '',
                trigger: 'manual'
            });
        } catch (logErr) {
            logger.warn('Failed to write AutoStoryLog for immediate story failure', {
                error: logErr?.message
            });
        }
    });

    return 'queued';
}

const GENERIC_FILENAMES = new Set([
    'download', 'downloads', 'image', 'images', 'img', 'photo', 'photos',
    'picture', 'pic', 'unnamed', 'untitled', 'file', 'scan', 'camera', 'temp'
]);

function inferNameFromFilename(originalname = '') {
    const base = String(originalname || '')
        .replace(/\.[a-z0-9]+$/i, '')
        .replace(/(?:whatsapp[_\s-]*image|img|photo|screenshot|pic|dsc|pxl)[_\s-]*\d*/gi, ' ')
        .replace(/[_\-.]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    if (!base || base.length < 2 || /^\d+$/.test(base) || GENERIC_FILENAMES.has(base.toLowerCase())) {
        return 'Featured Product';
    }
    return base
        .split(' ')
        .slice(0, 6)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ')
        .slice(0, 80);
}

export const productService = {
    create: async (workspaceId, data, file = null) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }

        const { postStoryNow = false, ...productFields } = data || {};
        const productId = new mongoose.Types.ObjectId();

        if (file?.buffer) {
            const uploaded = await cloudinaryService.uploadImageBuffer(file.buffer, {
                folder: 'autobiz/products',
                publicId: `${workspaceId}_${productId}`
            });
            productFields.imageUrl = uploaded.secureUrl;
            productFields.imagePublicId = uploaded.publicId;
        }

        const product = await Product.create({
            _id: productId,
            ...productFields,
            workspaceId
        });
        logger.info(`Product created: ${product.name} (workspace ${workspaceId})`);

        let storyStatus = 'skipped';
        if (postStoryNow) {
            const workspace = await Workspace.findById(workspaceId).select('autoStorySettings').lean();
            storyStatus = workspace ? triggerImmediateStoryPost(workspace, product) : 'not_connected';
        }

        return { product, storyStatus };
    },

    list: async (workspaceId, { search, category, includeUnavailable } = {}) => {
        const query = { workspaceId };

        if (!includeUnavailable) {
            query.isAvailable = true;
        }
        if (category && category !== 'All') {
            query.category = category;
        }
        if (search && search.trim()) {
            const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
            query.$or = [{ name: regex }, { description: regex }, { category: regex }];
        }

        return Product.find(query).sort({ createdAt: -1 }).lean();
    },

    getById: async (workspaceId, id) => {
        if (!mongoose.Types.ObjectId.isValid(id)) {
            throw new AppError('Product not found', 404);
        }
        const product = await Product.findOne({ _id: id, workspaceId });
        if (!product) {
            throw new AppError('Product not found in this workspace', 404);
        }
        return product;
    },

    update: async (workspaceId, id, data, file = null) => {
        const product = await productService.getById(workspaceId, id);
        const { postStoryNow: _ignored, ...updates } = data || {};
        const oldPublicId = product.imagePublicId;

        if (file?.buffer) {
            const uploaded = await cloudinaryService.uploadImageBuffer(file.buffer, {
                folder: 'autobiz/products',
                publicId: `${workspaceId}_${product._id}`
            });
            updates.imageUrl = uploaded.secureUrl;
            updates.imagePublicId = uploaded.publicId;
            updates.storyImageUrl = '';
            updates.storyImageGeneratedAt = null;
            updates.reelVideoUrl = '';
            updates.reelVideoGeneratedAt = null;
        } else if (updates.imageUrl !== undefined && updates.imageUrl !== product.imageUrl) {
            updates.storyImageUrl = '';
            updates.storyImageGeneratedAt = null;
            updates.reelVideoUrl = '';
            updates.reelVideoGeneratedAt = null;
        }

        Object.assign(product, updates);
        await product.save();

        if (file?.buffer && oldPublicId && oldPublicId !== product.imagePublicId) {
            await cloudinaryService.deleteImage(oldPublicId);
        }

        return product;
    },

    remove: async (workspaceId, id) => {
        const product = await productService.getById(workspaceId, id);
        const oldPublicId = product.imagePublicId;
        await product.deleteOne();
        if (oldPublicId) {
            await cloudinaryService.deleteImage(oldPublicId);
        }
        return { id };
    },

    aiDescribe: async (workspaceId, { name, category = 'General', price, keywords = '' }) => {
        const cleanName = aiPolicy.sanitizeUserInput(name, 160);
        const cleanCategory = aiPolicy.sanitizeUserInput(category || 'General', 80);
        const cleanKeywords = aiPolicy.sanitizeUserInput(keywords || '', 240);
        const priceStr = price !== undefined && price !== null && price !== ''
            ? `₹${Number(price).toLocaleString('en-IN')}`
            : '';

        const catTag = cleanCategory.replace(/[^a-zA-Z0-9]/g, '') || 'Shopping';
        const fallbackDescription = `${cleanName} — reliable ${cleanCategory.toLowerCase()} choice${priceStr ? ` at ${priceStr}` : ''}. Built for everyday performance${cleanKeywords ? ` with ${cleanKeywords}` : ''}.`;
        const fallbackCaption = `✨ Introducing ${cleanName}${priceStr ? ` at just ${priceStr}` : ''}! DM or tap our store link to enquire today. #AutoBiz #${catTag} #BestDeals #ShopLocal #NewArrival`;

        const prompt = [
            `Product: ${cleanName}`,
            `Category: ${cleanCategory}`,
            priceStr ? `Price: ${priceStr}` : '',
            cleanKeywords ? `Keywords: ${cleanKeywords}` : ''
        ]
            .filter(Boolean)
            .join('\n');

        const { data, source, limited } = await aiProvider.generateJsonWithMeta(prompt, {
            workspaceId,
            systemPrompt:
                'Write a crisp e-commerce product description (1-2 sentences, <= 240 chars) and an engaging Instagram caption with exactly 5 hashtags.',
            schemaHint: '{ "description": "string", "instagramCaption": "string with 5 hashtags" }'
        });

        if (data && typeof data.description === 'string' && data.description.trim()) {
            return {
                description: data.description.trim().slice(0, 400),
                instagramCaption:
                    typeof data.instagramCaption === 'string' && data.instagramCaption.trim()
                        ? data.instagramCaption.trim().slice(0, 500)
                        : fallbackCaption,
                source,
                ...(limited ? { limited: true } : {})
            };
        }

        return {
            description: fallbackDescription.slice(0, 400),
            instagramCaption: fallbackCaption,
            source: 'mock',
            ...(limited ? { limited: true } : {})
        };
    },

    analyzeImage: async (workspaceId, file) => {
        if (!file?.buffer) {
            throw new AppError('Please upload a product image to analyze.', 400);
        }

        const fallbackName = inferNameFromFilename(file.originalname);
        const fallbackDescription = `${fallbackName} — high-quality product ready for order and quick enquiry.`;

        const isGenericFile = fallbackName === 'Featured Product';
        const promptText = isGenericFile
            ? 'Carefully inspect what product is visually shown inside this image (look for shapes, screens, brand logos, text on the product, appliances, electronics, etc.) and return a concise retail product title, category, and 1-2 sentence highlights.'
            : `Carefully inspect the product visually shown in this image (optional filename hint: "${file.originalname}") and return its concise retail title, category, and 1-2 sentence selling highlights.`;

        const { data, source, limited } = await aiProvider.analyzeImageJson(
            file.buffer,
            file.mimetype,
            promptText,
            {
                workspaceId,
                systemPrompt:
                    'You are an expert e-commerce visual cataloging assistant for Indian retail stores. Identify the product strictly from what you SEE in the image itself — never copy generic filenames like "download" or "image". Do not fabricate prices.',
                schemaHint:
                    '{ "name": "concise product title <= 80 chars", "category": "General|Electronics|Appliances|Mobile|Fashion|Home & Kitchen|Furniture|Grocery|Accessories", "description": "1-2 crisp highlights <= 240 chars" }'
            }
        );

        if (data && typeof data.name === 'string' && data.name.trim()) {
            return {
                name: data.name.trim().slice(0, 120),
                category:
                    typeof data.category === 'string' && data.category.trim()
                        ? data.category.trim().slice(0, 60)
                        : 'General',
                description:
                    typeof data.description === 'string' && data.description.trim()
                        ? data.description.trim().slice(0, 400)
                        : fallbackDescription,
                source,
                ...(limited ? { limited: true } : {})
            };
        }

        return {
            name: fallbackName,
            category: 'General',
            description: fallbackDescription,
            source: 'mock',
            ...(limited ? { limited: true } : {})
        };
    }
};
