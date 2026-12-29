import { env, getPublicFrontendUrl } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { Workspace } from '../workspaces/workspace.model.js';
import { Product } from '../products/product.model.js';
import { AutoStoryLog } from '../autostory/autoStory.model.js';
import { credentialVault } from '../integrations/credentialVault.js';
import { metaProvider } from '../autostory/meta.provider.js';

const KEYWORD_TRIGGER_REGEX = /\b(link|catalog)\b/i;

function decryptWorkspaceToken(workspace) {
    const encrypted = workspace?.autoStorySettings?.metaCredentials?.encryptedPageAccessToken;
    if (!encrypted) return '';
    const secret = credentialVault.retrieveSecret(encrypted);
    return typeof secret === 'object' ? secret.pageAccessToken || '' : secret || '';
}

async function resolveProductForTrigger(workspaceId, mediaId = '') {
    if (mediaId) {
        const directMatch = await Product.findOne({
            workspaceId,
            $or: [{ lastIgReelId: String(mediaId) }, { lastIgStoryId: String(mediaId) }]
        }).lean();
        if (directMatch) return directMatch;

        const logMatch = await AutoStoryLog.findOne({
            workspaceId,
            $or: [
                { 'details.instagramReel.publishedId': String(mediaId) },
                { 'details.instagram.publishedId': String(mediaId) }
            ]
        })
            .sort({ postedAt: -1 })
            .lean();
        if (logMatch?.productId) {
            const fromLog = await Product.findOne({ _id: logMatch.productId, workspaceId }).lean();
            if (fromLog) return fromLog;
        }
    }

    return Product.findOne({
        workspaceId,
        isActive: true,
        isAvailable: true
    })
        .sort({ lastStoryPostedAt: -1, createdAt: -1 })
        .lean();
}

function buildAutoDmMessage(workspace, product) {
    const baseUrl = getPublicFrontendUrl();
    const highlightUrl = `${baseUrl}/store/${workspace.slug}?highlight=${product._id}`;
    const priceFormatted = `₹${Number(product.price || 0).toLocaleString('en-IN')}`;
    return [
        `Hi! Here is your direct link for ${product.name} (${priceFormatted}) at ${workspace.name}:`,
        '',
        highlightUrl,
        '',
        'Tap the link above to view this product and browse our complete catalog!'
    ].join('\n');
}

async function processSingleTrigger({
    igAccountId,
    text,
    commentId = '',
    recipientId = '',
    mediaId = ''
}) {
    if (!igAccountId || !KEYWORD_TRIGGER_REGEX.test(String(text || ''))) {
        return { matched: false };
    }

    const workspace = await Workspace.findOne({
        'autoStorySettings.metaCredentials.instagramBusinessAccountId': String(igAccountId)
    }).lean();

    if (!workspace) {
        logger.warn(`Meta Auto-DM skipped: no workspace linked to IG account ${igAccountId}`);
        return { matched: true, sent: false, reason: 'workspace_not_found' };
    }

    const token = decryptWorkspaceToken(workspace);
    if (!token) {
        logger.warn(`Meta Auto-DM skipped: missing access token for workspace ${workspace.slug}`);
        return { matched: true, sent: false, reason: 'missing_token' };
    }

    const product = await resolveProductForTrigger(workspace._id, mediaId);
    if (!product) {
        return { matched: true, sent: false, reason: 'product_not_found' };
    }

    const message = buildAutoDmMessage(workspace, product);
    try {
        await metaProvider.sendInstagramDm({
            instagramBusinessAccountId: String(igAccountId),
            pageAccessToken: token,
            commentId: commentId ? String(commentId) : '',
            recipientId: commentId ? '' : String(recipientId),
            message
        });
        logger.info(
            `Meta Auto-DM sent for product "${product.name}" (${workspace.slug}) via ${commentId ? 'comment' : 'story_reply'}`
        );
        return {
            matched: true,
            sent: true,
            productId: String(product._id),
            workspaceSlug: workspace.slug
        };
    } catch (err) {
        logger.warn(`Meta Auto-DM delivery failed for workspace ${workspace.slug}: ${err.message}`);
        return { matched: true, sent: false, reason: err.message };
    }
}

export const metaWebhookService = {
    verifyChallenge: (query = {}) => {
        const mode = query['hub.mode'];
        const verifyToken = query['hub.verify_token'];
        const challenge = query['hub.challenge'];
        const expected = process.env.META_WEBHOOK_VERIFY_TOKEN || env.META_WEBHOOK_VERIFY_TOKEN || '';

        if (mode === 'subscribe' && expected && verifyToken === expected) {
            return { verified: true, challenge: String(challenge || '') };
        }
        return { verified: false, challenge: '' };
    },

    handleEvent: async (payload = {}) => {
        if (payload?.object !== 'instagram' || !Array.isArray(payload.entry)) {
            return { received: true, processed: 0, repliesSent: 0 };
        }

        const results = [];
        for (const entry of payload.entry) {
            const entryIgId = String(entry?.id || '');

            // 1. Reel / Post comments ("LINK" or "CATALOG")
            if (Array.isArray(entry?.changes)) {
                for (const change of entry.changes) {
                    if (change?.field !== 'comments') continue;
                    const value = change.value || {};
                    const fromId = String(value.from?.id || '');
                    if (fromId && entryIgId && fromId === entryIgId) continue;

                    const res = await processSingleTrigger({
                        igAccountId: entryIgId,
                        text: value.text || '',
                        commentId: value.id || '',
                        mediaId: value.media?.id || ''
                    });
                    if (res.matched) results.push(res);
                }
            }

            // 2. Story replies & direct messages ("LINK" or "CATALOG")
            if (Array.isArray(entry?.messaging)) {
                for (const event of entry.messaging) {
                    const msg = event?.message;
                    if (!msg || msg.is_echo) continue;

                    const senderId = String(event.sender?.id || '');
                    const recipientId = String(event.recipient?.id || entryIgId);
                    if (!senderId || senderId === recipientId) continue;

                    const storyOrMediaId = msg.reply_to?.story?.id || msg.reply_to?.mid || '';
                    const res = await processSingleTrigger({
                        igAccountId: recipientId,
                        text: msg.text || '',
                        recipientId: senderId,
                        mediaId: storyOrMediaId
                    });
                    if (res.matched) results.push(res);
                }
            }
        }

        const repliesSent = results.filter((r) => r.sent).length;
        return {
            received: true,
            processed: results.length,
            repliesSent,
            results
        };
    }
};
