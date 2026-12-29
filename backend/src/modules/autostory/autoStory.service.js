import cron from 'node-cron';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../config/logger.js';
import { Workspace } from '../workspaces/workspace.model.js';
import { Product } from '../products/product.model.js';
import { credentialVault } from '../integrations/credentialVault.js';
import { AutoStoryLog } from './autoStory.model.js';
import { metaProvider } from './meta.provider.js';
import { storeService } from '../store/store.service.js';
import { aiProvider } from '../../integrations/ai.provider.js';
import { cloudinaryService } from '../../config/cloudinary.js';

function getCurrentHourInTimezone(timeZone = process.env.TZ || 'Asia/Kolkata') {
    try {
        const formatted = new Intl.DateTimeFormat('en-US', {
            timeZone,
            hour: 'numeric',
            hour12: false
        }).format(new Date());
        const parsed = Number.parseInt(formatted, 10);
        if (Number.isFinite(parsed)) {
            return parsed % 24;
        }
    } catch {
        // Fallback to local runtime hour if an invalid TZ string is configured
    }
    return new Date().getHours();
}

const buildStoryCaption = async (product, workspace) => {
    const priceStr = product?.price !== undefined ? `₹${Number(product.price).toLocaleString('en-IN')}` : '';
    const fallback = `${product.name}${priceStr ? ` — ${priceStr}` : ''} at ${workspace.name}! Tap to enquire on WhatsApp. #AutoBiz #${(product.category || 'Deals').replace(/[^a-zA-Z0-9]/g, '') || 'Deals'}`;
    try {
        const res = await aiProvider.generateCompletion(
            `Create a short 1-sentence Instagram Story promo caption (<= 160 chars) with 3 hashtags for "${product.name}" (${priceStr || 'best price'}) at "${workspace.name}".`,
            {
                workspaceId: workspace._id,
                systemPrompt: 'Write concise, punchy retail social story copy.'
            }
        );
        if (res && res.source !== 'mock' && res.content) {
            return res.content.trim().slice(0, 220);
        }
    } catch (err) {
        logger.warn(`AutoStory AI caption fallback used: ${err.message}`);
    }
    return fallback;
};

const buildReelCaption = (product, workspace) => {
    const priceStr =
        product?.price !== undefined ? `₹${Number(product.price).toLocaleString('en-IN')}` : '';
    const desc = String(product?.description || '').trim();
    const shortDesc = desc.length > 200 ? `${desc.slice(0, 197)}...` : desc;
    const catTag = (product?.category || 'Shopping').replace(/[^a-zA-Z0-9]/g, '') || 'Shopping';
    return [
        ` ${product.name}${priceStr ? ` — ${priceStr}` : ''}`,
        shortDesc,
        ` Available now at ${workspace.name || 'our store'}`,
        '',
        "Comment 'LINK' below to get the direct product & full catalog link in your DM ",
        `#AutoBiz #${catTag} #NewArrival #BestDeals`
    ]
        .filter((line) => line !== undefined && line !== null && line !== '')
        .join('\n')
        .slice(0, 2100);
};

const isMetaTokenExpiredError = (errors = []) =>
    errors.some((msg) =>
        /session has expired|error validating access token|oauthexception|invalid oauth|token.*expired/i.test(
            String(msg || '')
        )
    );

async function markMetaTokenExpiredIfNeeded(workspaceId, errors = []) {
    if (!isMetaTokenExpiredError(errors)) return false;
    try {
        await Workspace.updateOne(
            { _id: workspaceId },
            { $set: { 'autoStorySettings.metaCredentials.status': 'error' } }
        );
    } catch (err) {
        logger.warn(`Could not mark Meta token expired for workspace ${workspaceId}: ${err.message}`);
    }
    return true;
}

const getDecryptedToken = (workspace) => {
    const encrypted = workspace.autoStorySettings?.metaCredentials?.encryptedPageAccessToken;
    if (!encrypted) return '';
    const secret = credentialVault.retrieveSecret(encrypted);
    return typeof secret === 'object' ? secret.pageAccessToken || '' : secret || '';
};

async function resolveStoryImageUrl(workspace, product) {
    const hasFreshCachedStory = Boolean(
        product.storyImageUrl &&
        product.storyImageGeneratedAt &&
        (!product.updatedAt || new Date(product.storyImageGeneratedAt).getTime() >= new Date(product.updatedAt).getTime())
    );
    if (hasFreshCachedStory) {
        return product.storyImageUrl;
    }

    const { absoluteUrl, localPath } = await storeService.getStoryImageUrl(workspace.slug, product._id);
    if (!cloudinaryService.isCloudinaryConfigured()) {
        logger.warn('Cloudinary not configured; falling back to local story image URL', {
            workspaceId: String(workspace._id),
            productId: String(product._id)
        });
        return absoluteUrl;
    }

    try {
        const uploaded = await cloudinaryService.uploadImageFile(localPath, {
            folder: 'autobiz/stories',
            publicId: `${workspace._id}_${product._id}`
        });
        product.storyImageUrl = uploaded.secureUrl;
        product.storyImageGeneratedAt = new Date();
        if (typeof product.save === 'function') {
            await product.save({ timestamps: false });
        }
        return uploaded.secureUrl;
    } catch (err) {
        logger.warn('Cloudinary story image upload failed; falling back to local story image URL', {
            workspaceId: String(workspace._id),
            productId: String(product._id),
            error: err?.message
        });
        return absoluteUrl;
    }
}

async function resolveReelVideoUrl(workspace, product) {
    const hasFreshCachedReel = Boolean(
        product.reelVideoUrl &&
        product.reelVideoGeneratedAt &&
        (!product.updatedAt || new Date(product.reelVideoGeneratedAt).getTime() >= new Date(product.updatedAt).getTime())
    );
    if (hasFreshCachedReel) {
        return product.reelVideoUrl;
    }

    const { absoluteUrl, localPath } = await storeService.getReelVideoUrl(workspace.slug, product._id);
    if (!cloudinaryService.isCloudinaryConfigured()) {
        logger.warn('Cloudinary not configured; falling back to local reel video URL', {
            workspaceId: String(workspace._id),
            productId: String(product._id)
        });
        return absoluteUrl;
    }

    try {
        const uploaded = await cloudinaryService.uploadVideoFile(localPath, {
            folder: 'autobiz/reels',
            publicId: `${workspace._id}_${product._id}`
        });
        product.reelVideoUrl = uploaded.secureUrl;
        product.reelVideoGeneratedAt = new Date();
        if (typeof product.save === 'function') {
            await product.save({ timestamps: false });
        }
        return uploaded.secureUrl;
    } catch (err) {
        logger.warn('Cloudinary reel video upload failed; falling back to local reel video URL', {
            workspaceId: String(workspace._id),
            productId: String(product._id),
            error: err?.message
        });
        return absoluteUrl;
    }
}

export const autoStoryService = {
    // ---------- Settings ----------
    getSettings: async (workspaceId) => {
        const workspace = await Workspace.findById(workspaceId).select('autoStorySettings name slug');
        if (!workspace) throw new AppError('Workspace not found', 404);
        const creds = workspace.autoStorySettings?.metaCredentials || {};
        return {
            enabled: creds ? workspace.autoStorySettings.enabled : false,
            postHour: workspace.autoStorySettings?.postHour ?? 10,
            postToInstagram: workspace.autoStorySettings?.postToInstagram ?? true,
            postToFacebook: workspace.autoStorySettings?.postToFacebook ?? true,
            metaCredentials: {
                facebookPageId: creds.facebookPageId || '',
                instagramBusinessAccountId: creds.instagramBusinessAccountId || '',
                // Never expose the raw token — only connection status
                status: creds.status || 'not_connected',
                connectedPageName: creds.connectedPageName || '',
                lastTestedAt: creds.lastTestedAt || null,
                hasToken: Boolean(creds.encryptedPageAccessToken)
            }
        };
    },

    updateSettings: async (workspaceId, patch = {}) => {
        const workspace = await Workspace.findById(workspaceId);
        if (!workspace) throw new AppError('Workspace not found', 404);

        workspace.autoStorySettings = workspace.autoStorySettings || {};
        if (typeof patch.enabled === 'boolean') workspace.autoStorySettings.enabled = patch.enabled;
        if (patch.postHour !== undefined) {
            const hour = Number(patch.postHour);
            if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
                throw new AppError('postHour must be an integer between 0 and 23', 400);
            }
            workspace.autoStorySettings.postHour = hour;
        }
        if (typeof patch.postToInstagram === 'boolean') workspace.autoStorySettings.postToInstagram = patch.postToInstagram;
        if (typeof patch.postToFacebook === 'boolean') workspace.autoStorySettings.postToFacebook = patch.postToFacebook;

        await workspace.save();
        return autoStoryService.getSettings(workspaceId);
    },

    // ---------- Meta credentials ----------
    saveMetaCredentials: async (workspaceId, { facebookPageId, instagramBusinessAccountId, pageAccessToken }) => {
        const workspace = await Workspace.findById(workspaceId);
        if (!workspace) throw new AppError('Workspace not found', 404);
        if (!facebookPageId || !pageAccessToken) {
            throw new AppError('Facebook Page ID and Page Access Token are required', 400);
        }

        workspace.autoStorySettings = workspace.autoStorySettings || {};
        workspace.autoStorySettings.metaCredentials = workspace.autoStorySettings.metaCredentials || {};
        workspace.autoStorySettings.metaCredentials.facebookPageId = String(facebookPageId).trim();
        workspace.autoStorySettings.metaCredentials.instagramBusinessAccountId = String(
            instagramBusinessAccountId || ''
        ).trim();
        workspace.autoStorySettings.metaCredentials.encryptedPageAccessToken = credentialVault.storeSecret({
            pageAccessToken: String(pageAccessToken).trim()
        });

        // Test immediately and persist the status
        const test = await metaProvider.testConnection({
            facebookPageId: workspace.autoStorySettings.metaCredentials.facebookPageId,
            instagramBusinessAccountId: workspace.autoStorySettings.metaCredentials.instagramBusinessAccountId,
            pageAccessToken: String(pageAccessToken).trim()
        });

        workspace.autoStorySettings.metaCredentials.status = test.connected ? 'connected' : 'error';
        workspace.autoStorySettings.metaCredentials.connectedPageName = test.pageName || '';
        workspace.autoStorySettings.metaCredentials.lastTestedAt = new Date();
        await workspace.save();

        if (!test.connected) {
            throw new AppError(`Credentials saved, but connection test failed: ${test.error}`, 400, test);
        }
        return { test, settings: await autoStoryService.getSettings(workspaceId) };
    },

    testMetaConnection: async (workspaceId) => {
        const workspace = await Workspace.findById(workspaceId);
        if (!workspace) throw new AppError('Workspace not found', 404);
        const creds = workspace.autoStorySettings?.metaCredentials || {};
        const token = getDecryptedToken(workspace);
        if (!token) throw new AppError('No Meta credentials saved yet', 400);

        const test = await metaProvider.testConnection({
            facebookPageId: creds.facebookPageId,
            instagramBusinessAccountId: creds.instagramBusinessAccountId,
            pageAccessToken: token
        });

        workspace.autoStorySettings.metaCredentials.status = test.connected ? 'connected' : 'error';
        workspace.autoStorySettings.metaCredentials.lastTestedAt = new Date();
        if (test.pageName) workspace.autoStorySettings.metaCredentials.connectedPageName = test.pageName;
        await workspace.save();

        return test;
    },

    // ---------- Rotation ----------
    /**
     * Next product in rotation: active, available, included in auto-story,
     * oldest lastStoryPostedAt first — so the full catalog rotates before repeats.
     */
    selectNextProduct: async (workspaceId) => {
        return Product.findOne({
            workspaceId,
            isActive: true,
            isAvailable: true,
            includeInAutoStory: true
        }).sort({ lastStoryPostedAt: 1, createdAt: 1 });
    },

    getRotationPreview: async (workspaceId, count = 3) => {
        const products = await Product.find({
            workspaceId,
            isActive: true,
            isAvailable: true,
            includeInAutoStory: true
        })
            .select('name price category imageUrl lastStoryPostedAt')
            .sort({ lastStoryPostedAt: 1, createdAt: 1 })
            .limit(count)
            .lean();

        const labels = ['Today', 'Tomorrow', 'Day 3'];
        return products.map((p, i) => ({ ...p, scheduledLabel: labels[i] || `Day ${i + 1}` }));
    },

    // ---------- Publishing ----------
    publishForProduct: async (workspace, product, { trigger = 'auto' } = {}) => {
        const creds = workspace.autoStorySettings?.metaCredentials || {};
        const token = getDecryptedToken(workspace);
        const [imageUrl, caption] = await Promise.all([
            resolveStoryImageUrl(workspace, product),
            buildStoryCaption(product, workspace)
        ]);

        const results = { instagram: null, facebook: null, errors: [], caption };
        const postInstagram = workspace.autoStorySettings?.postToInstagram !== false;
        const postFacebook = workspace.autoStorySettings?.postToFacebook !== false;

        if (postInstagram && creds.instagramBusinessAccountId) {
            try {
                results.instagram = await metaProvider.publishInstagramStory({
                    instagramBusinessAccountId: creds.instagramBusinessAccountId,
                    pageAccessToken: token,
                    imageUrl
                });
            } catch (err) {
                results.errors.push(`Instagram: ${err.message}`);
            }
        }

        if (postFacebook && creds.facebookPageId) {
            try {
                results.facebook = await metaProvider.publishFacebookStory({
                    facebookPageId: creds.facebookPageId,
                    pageAccessToken: token,
                    imageUrl
                });
            } catch (err) {
                results.errors.push(`Facebook: ${err.message}`);
            }
        }

        const succeeded = Boolean(results.instagram || results.facebook);
        const status = results.errors.length === 0 ? 'success' : succeeded ? 'partial' : 'error';
        const platform = postInstagram && postFacebook ? 'both' : postInstagram ? 'instagram' : 'facebook';

        await AutoStoryLog.create({
            workspaceId: workspace._id,
            productId: product._id,
            productName: product.name,
            platform,
            status,
            message:
                status === 'success'
                    ? `Story published for "${product.name}"`
                    : `Story posting issues for "${product.name}": ${results.errors.join('; ')}`,
            imageUrl,
            details: results,
            trigger
        });

        if (succeeded) {
            product.lastStoryPostedAt = new Date();
            if (results.instagram?.publishedId) {
                product.lastIgStoryId = String(results.instagram.publishedId);
            }
            await product.save({ timestamps: false });
        } else {
            await markMetaTokenExpiredIfNeeded(workspace._id, results.errors);
        }

        return { status, imageUrl, caption, results };
    },

    publishReelForProduct: async (workspace, product, { trigger = 'manual' } = {}) => {
        const creds = workspace.autoStorySettings?.metaCredentials || {};
        const token = getDecryptedToken(workspace);
        const videoUrl = await resolveReelVideoUrl(workspace, product);
        const caption = buildReelCaption(product, workspace);

        const results = { instagramReel: null, facebookVideo: null, errors: [], caption, videoUrl };
        const postInstagram = workspace.autoStorySettings?.postToInstagram !== false;
        const postFacebook = workspace.autoStorySettings?.postToFacebook !== false;

        if (postInstagram && creds.instagramBusinessAccountId) {
            try {
                results.instagramReel = await metaProvider.publishInstagramReel({
                    instagramBusinessAccountId: creds.instagramBusinessAccountId,
                    pageAccessToken: token,
                    videoUrl,
                    caption
                });
            } catch (err) {
                results.errors.push(`Instagram Reel: ${err.message}`);
            }
        }

        if (postFacebook && creds.facebookPageId) {
            try {
                results.facebookVideo = await metaProvider.publishFacebookVideo({
                    facebookPageId: creds.facebookPageId,
                    pageAccessToken: token,
                    videoUrl,
                    description: caption
                });
            } catch (err) {
                results.errors.push(`Facebook Video: ${err.message}`);
            }
        }

        const succeeded = Boolean(results.instagramReel || results.facebookVideo);
        const status = results.errors.length === 0 ? 'success' : succeeded ? 'partial' : 'error';
        const platform = postInstagram && postFacebook ? 'both' : postInstagram ? 'instagram' : 'facebook';

        await AutoStoryLog.create({
            workspaceId: workspace._id,
            productId: product._id,
            productName: product.name,
            platform,
            status,
            message:
                status === 'success'
                    ? `Reel published for "${product.name}"`
                    : `Reel posting issues for "${product.name}": ${results.errors.join('; ')}`,
            imageUrl: product.storyImageUrl || product.imageUrl || '',
            details: results,
            trigger
        });

        if (succeeded && results.instagramReel?.publishedId && typeof product.save === 'function') {
            product.lastIgReelId = String(results.instagramReel.publishedId);
            await product.save({ timestamps: false });
        } else if (!succeeded) {
            await markMetaTokenExpiredIfNeeded(workspace._id, results.errors);
        }

        return { status, videoUrl, caption, results };
    },

    postStoryNow: async (workspaceId, productId, trigger = 'manual') => {
        const workspace = await Workspace.findById(workspaceId);
        if (!workspace) throw new AppError('Workspace not found', 404);

        const creds = workspace.autoStorySettings?.metaCredentials || {};
        if (creds.status !== 'connected' || !creds.encryptedPageAccessToken) {
            throw new AppError(
                creds.status === 'error'
                    ? 'Instagram / Meta session expired. Please update your Page Access Token in Integrations.'
                    : 'Connect Instagram & Facebook in Integrations before posting stories',
                400
            );
        }

        const product = productId
            ? await Product.findOne({ _id: productId, workspaceId })
            : await autoStoryService.selectNextProduct(workspaceId);
        if (!product) throw new AppError('No active product available for story posting', 404);

        const storyResult = await autoStoryService.publishForProduct(workspace, product, { trigger });

        let reelResult = null;
        try {
            reelResult = await autoStoryService.publishReelForProduct(workspace, product, { trigger });
        } catch (err) {
            logger.warn(`Auto-Reel failed gracefully for product ${product._id}: ${err.message}`);
        }

        const storyPosted = Boolean(storyResult?.results?.instagram || storyResult?.results?.facebook);
        const reelPosted = Boolean(reelResult?.results?.instagramReel || reelResult?.results?.facebookVideo);
        const errors = [
            ...(storyResult?.results?.errors || []),
            ...(reelResult?.results?.errors || [])
        ];

        return {
            product: { id: product._id, name: product.name },
            ...storyResult,
            reel: reelResult,
            storyPosted,
            reelPosted,
            errors
        };
    },

    // ---------- 24-Hour Cron ----------
    runHourlyCycle: async () => {
        const currentHour = getCurrentHourInTimezone();
        const orgs = await Workspace.find({ 'autoStorySettings.enabled': true });

        const due = orgs.filter((org) => (org.autoStorySettings?.postHour ?? 10) === currentHour);
        if (due.length === 0) return { ran: 0 };

        logger.info(`Auto-story cron: ${due.length} organization(s) due at hour ${currentHour}`);

        for (const workspace of due) {
            try {
                const creds = workspace.autoStorySettings?.metaCredentials || {};
                if (creds.status !== 'connected' || !creds.encryptedPageAccessToken) {
                    await AutoStoryLog.create({
                        workspaceId: workspace._id,
                        status: 'error',
                        message: 'Auto-story skipped: Meta account not connected.',
                        trigger: 'auto'
                    });
                    continue;
                }
                const product = await autoStoryService.selectNextProduct(workspace._id);
                if (!product) {
                    await AutoStoryLog.create({
                        workspaceId: workspace._id,
                        status: 'error',
                        message: 'Auto-story skipped: no active product in rotation.',
                        trigger: 'auto'
                    });
                    continue;
                }
                const result = await autoStoryService.publishForProduct(workspace, product, { trigger: 'auto' });
                logger.info(`Auto-story for ${workspace.slug}: ${result.status}`);
            } catch (err) {
                logger.error(`Auto-story failed for workspace ${workspace._id}: ${err.message}`);
                try {
                    await AutoStoryLog.create({
                        workspaceId: workspace._id,
                        status: 'error',
                        message: `Auto-story failed: ${err.message}`,
                        trigger: 'auto'
                    });
                } catch { /* ignore secondary log failure */ }
            }
        }
        return { ran: due.length };
    },

    // ---------- Scheduler ----------
    initAutoStoryScheduler: () => {
        // Runs at minute 0 of every hour; orgs fire when current hour === postHour
        cron.schedule('0 * * * *', async () => {
            try {
                await autoStoryService.runHourlyCycle();
            } catch (err) {
                logger.error(`Auto-story cron cycle error: ${err.message}`);
            }
        });
        logger.info('Auto-story scheduler active (hourly, 24-hour rotation).');
    },

    // ---------- Posting history ----------
    getLogs: async (workspaceId, { limit = 20 } = {}) =>
        AutoStoryLog.find({ workspaceId })
            .sort({ postedAt: -1 })
            .limit(Math.min(Number(limit) || 20, 100))
            .lean()
};
