import path from 'path';
import fs from 'fs/promises';
import { fileURLToPath } from 'url';
import { AppError } from '../../utils/AppError.js';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { Workspace } from '../workspaces/workspace.model.js';
import { Product } from '../products/product.model.js';
import { enquiryService } from '../enquiries/enquiry.service.js';
import { generateStoryImage } from './storyImage.generator.js';
import { generateReelVideo } from './reelVideo.generator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const STORY_ASSETS_DIR = path.resolve(__dirname, '../../uploads/stories');

const publicWorkspaceProjection = (workspace) => ({
    id: workspace._id,
    name: workspace.name,
    slug: workspace.slug,
    tagline: workspace.storeSettings?.tagline || '',
    location: workspace.storeSettings?.location || '',
    logoUrl: workspace.storeSettings?.logoUrl || '',
    whatsappNumber: workspace.storeSettings?.whatsappNumber || ''
});

export const storeService = {
    /**
     * Public storefront data (no auth) — organization info + live catalog.
     */
    getStorefront: async (orgSlug) => {
        const workspace = await Workspace.findOne({ slug: String(orgSlug).toLowerCase() });
        if (!workspace) {
            throw new AppError('Store not found', 404);
        }
        if (workspace.storeSettings?.storeEnabled === false) {
            throw new AppError('This storefront is currently unavailable', 404);
        }

        const products = await Product.find({
            workspaceId: workspace._id,
            isActive: true,
            isAvailable: true
        })
            .select('name description price currency category imageUrl stockStatus')
            .sort({ createdAt: -1 })
            .lean();

        const categories = [...new Set(products.map((p) => p.category).filter(Boolean))];

        return {
            workspace: publicWorkspaceProjection(workspace),
            products,
            categories
        };
    },

    /**
     * Public enquiry from the storefront "Enquire Now" form.
     * Creates the enquiry (AI classification + workflow routing happen inside
     * enquiryService.create) linked to organizationId and productId.
     */
    createPublicEnquiry: async (orgSlug, payload = {}) => {
        const workspace = await Workspace.findOne({ slug: String(orgSlug).toLowerCase() });
        if (!workspace) {
            throw new AppError('Store not found', 404);
        }
        // A disabled storefront must NOT accept public enquiries.
        if (workspace.storeSettings?.storeEnabled === false) {
            throw new AppError('This storefront is currently unavailable', 404);
        }

        const { name, phone, message, productId } = payload;
        if (!name || !String(name).trim()) {
            throw new AppError('Customer name is required', 400);
        }
        if (!phone || !String(phone).trim()) {
            throw new AppError('Phone / WhatsApp number is required', 400);
        }

        let product = null;
        if (productId) {
            product = await Product.findOne({
                _id: productId,
                workspaceId: workspace._id,
                isActive: true
            });
            if (!product) {
                throw new AppError('Product not found in this store', 404);
            }
        }

        const productName = product ? product.name : 'General Enquiry';
        const enquiryMessage =
            message && String(message).trim()
                ? String(message).trim()
                : `Hi, I am interested in ${productName}. Please share best price and availability.`;

        // Enquiry schema requires an email; storefront customers only provide phone,
        // so we synthesize a tracked placeholder address.
        const placeholderEmail = 'store-customer@catalog.autobiz.local';

        const enquiryResult = await enquiryService.createCustomerEnquiry(
            workspace._id,
            {
                name: String(name).trim(),
                email: placeholderEmail,
                phone: String(phone).trim(),
                subject: `Product Enquiry: ${productName}`,
                message: enquiryMessage,
                source: 'website',
                priority: 'high',
                metadata: {
                    storeSlug: workspace.slug,
                    productId: product ? product._id.toString() : null,
                    productName,
                    productPrice: product ? product.price : null,
                    productCategory: product ? product.category : null,
                    origin: 'public_storefront'
                }
            },
            null,
            'Store Catalog'
        );

        return { ...enquiryResult, product, workspace };
    },

    /**
     * Lightweight lead event when a customer taps the WhatsApp button.
     * Never blocks the customer — failures are swallowed and logged.
     */
    logWhatsappLead: async (orgSlug, payload = {}) => {
        try {
            const workspace = await Workspace.findOne({ slug: String(orgSlug).toLowerCase() });
            if (!workspace) return { logged: false, reason: 'store_not_found' };
            if (workspace.storeSettings?.storeEnabled === false) {
                return { logged: false, reason: 'store_unavailable' };
            }

            const { productId, name, phone } = payload;
            let product = null;
            if (productId) {
                product = await Product.findOne({ _id: productId, workspaceId: workspace._id });
            }

            const productName = product ? product.name : 'the catalog';
            const customerName = name && String(name).trim() ? String(name).trim() : 'WhatsApp Catalog Visitor';
            const customerPhone = phone && String(phone).trim() ? String(phone).trim() : '';

            const enquiryResult = await enquiryService.createCustomerEnquiry(
                workspace._id,
                {
                    name: customerName,
                    email: 'whatsapp-lead@catalog.autobiz.local',
                    phone: customerPhone,
                    subject: `WhatsApp Interest: ${productName}`,
                    message: `Customer tapped the WhatsApp button on the online catalog for "${productName}" and was redirected to WhatsApp chat.`,
                    source: 'whatsapp',
                    priority: 'medium',
                    metadata: {
                        storeSlug: workspace.slug,
                        productId: product ? product._id.toString() : null,
                        productName,
                        productPrice: product ? product.price : null,
                        origin: 'public_storefront',
                        leadType: 'whatsapp_redirect'
                    }
                },
                null,
                'Store Catalog'
            );
            return { logged: true };
        } catch (err) {
            logger.warn(`WhatsApp lead log skipped: ${err.message}`);
            return { logged: false, reason: err.message };
        }
    },

    /**
     * Generates (and caches on disk) the 9:16 vertical story image for a product.
     * Returns an absolute public URL that Meta Graph API can fetch.
     */
    getStoryImageUrl: async (orgSlug, productId) => {
        const workspace = await Workspace.findOne({ slug: String(orgSlug).toLowerCase() });
        if (!workspace) {
            throw new AppError('Store not found', 404);
        }
        const product = await Product.findOne({ _id: productId, workspaceId: workspace._id, isActive: true });
        if (!product) {
            throw new AppError('Product not found in this store', 404);
        }

        const dir = path.join(STORY_ASSETS_DIR, workspace._id.toString());
        await fs.mkdir(dir, { recursive: true });
        const filePath = path.join(dir, `${product._id}.jpg`);

        // Re-generate if the product was updated after the last render
        let needsRender = true;
        try {
            const stat = await fs.stat(filePath);
            needsRender = stat.mtimeMs < new Date(product.updatedAt).getTime();
        } catch {
            needsRender = true;
        }

        if (needsRender) {
            const buffer = await generateStoryImage({ workspace, product });
            await fs.writeFile(filePath, buffer);
        }

        const baseUrl = env.SERVER_BASE_URL || `http://localhost:${env.PORT}`;
        return {
            absoluteUrl: `${baseUrl}/api/v1/store/assets/${workspace._id.toString()}/${product._id}.jpg`,
            localPath: filePath
        };
    },

    sendStoryImage: async (orgSlug, productId, res) => {
        const { localPath } = await storeService.getStoryImageUrl(orgSlug, productId);
        res.setHeader('Content-Type', 'image/jpeg');
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.sendFile(localPath);
    },

    /**
     * Generates (and caches on disk) the 6s 9:16 H.264 vertical product Reel (.mp4).
     */
    getReelVideoUrl: async (orgSlug, productId) => {
        const workspace = await Workspace.findOne({ slug: String(orgSlug).toLowerCase() });
        if (!workspace) {
            throw new AppError('Store not found', 404);
        }
        const product = await Product.findOne({ _id: productId, workspaceId: workspace._id, isActive: true });
        if (!product) {
            throw new AppError('Product not found in this store', 404);
        }

        const dir = path.join(STORY_ASSETS_DIR, 'reels', workspace._id.toString());
        await fs.mkdir(dir, { recursive: true });
        const filePath = path.join(dir, `${product._id}.mp4`);

        let needsRender = true;
        try {
            const stat = await fs.stat(filePath);
            needsRender = stat.mtimeMs < new Date(product.updatedAt).getTime();
        } catch {
            needsRender = true;
        }

        if (needsRender) {
            await generateReelVideo({ workspace, product, outputPath: filePath });
        }

        const baseUrl = env.SERVER_BASE_URL || `http://localhost:${env.PORT}`;
        return {
            absoluteUrl: `${baseUrl}/api/v1/store/assets/reels/${workspace._id.toString()}/${product._id}.mp4`,
            localPath: filePath
        };
    }
};
