import { AppError } from '../../utils/AppError.js';
import { logger } from '../../config/logger.js';

const GRAPH_BASE = 'https://graph.facebook.com/v21.0';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const graphRequest = async (path, { method = 'GET', params = {}, body = null } = {}) => {
    const url = new URL(`${GRAPH_BASE}${path}`);
    Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));

    let res;
    try {
        res = await fetch(url.toString(), {
            method,
            headers: body ? { 'Content-Type': 'application/json' } : undefined,
            body: body ? JSON.stringify(body) : undefined,
            signal: AbortSignal.timeout(20000)
        });
    } catch (err) {
        throw new AppError(`Meta Graph API unreachable: ${err.message}`, 502);
    }

    let json;
    try {
        json = await res.json();
    } catch {
        throw new AppError(`Meta Graph API returned invalid response (HTTP ${res.status})`, 502);
    }

    if (!res.ok || json.error) {
        const message = json?.error?.message || `HTTP ${res.status}`;
        logger.warn(`Meta Graph API error on ${method} ${path}: ${message}`);
        throw new AppError(`Meta API: ${message}`, res.status === 401 || res.status === 403 ? 401 : 502);
    }
    return json;
};

export const metaProvider = {
    /**
     * Validates the saved Meta credentials by fetching the page & IG profile.
     */
    testConnection: async ({ facebookPageId, instagramBusinessAccountId, pageAccessToken }) => {
        const result = {
            connected: false,
            pageName: '',
            igUsername: '',
            error: ''
        };

        if (!pageAccessToken) return { ...result, error: 'Page Access Token is required' };

        try {
            const page = await graphRequest(`/${facebookPageId}`, {
                params: { fields: 'name,access_token', access_token: pageAccessToken }
            });
            result.pageName = page.name || facebookPageId;
        } catch (err) {
            return { ...result, error: `Facebook Page check failed: ${err.message}` };
        }

        if (instagramBusinessAccountId) {
            try {
                const ig = await graphRequest(`/${instagramBusinessAccountId}`, {
                    params: { fields: 'username', access_token: pageAccessToken }
                });
                result.igUsername = ig.username || instagramBusinessAccountId;
            } catch (err) {
                return { ...result, error: `Instagram account check failed: ${err.message}` };
            }
        }

        result.connected = true;
        return result;
    },

    /**
     * Instagram Story: create media container (STORIES) then publish it.
     */
    publishInstagramStory: async ({ instagramBusinessAccountId, pageAccessToken, imageUrl }) => {
        if (!instagramBusinessAccountId || !pageAccessToken || !imageUrl) {
            throw new AppError('Instagram publishing requires IG account id, token and image url', 400);
        }
        const container = await graphRequest(`/${instagramBusinessAccountId}/media`, {
            method: 'POST',
            params: {
                image_url: imageUrl,
                media_type: 'STORIES',
                access_token: pageAccessToken
            }
        });
        const published = await graphRequest(`/${instagramBusinessAccountId}/media_publish`, {
            method: 'POST',
            params: {
                creation_id: container.id,
                access_token: pageAccessToken
            }
        });
        return { containerId: container.id, publishedId: published.id };
    },

    /**
     * Polls an Instagram media container until status_code === 'FINISHED'.
     */
    pollInstagramContainerStatus: async ({
        creationId,
        pageAccessToken,
        maxAttempts = 20,
        intervalMs = 3500
    }) => {
        for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
            const statusRes = await graphRequest(`/${creationId}`, {
                params: {
                    fields: 'status_code,status',
                    access_token: pageAccessToken
                }
            });
            const code = String(statusRes?.status_code || '').toUpperCase();
            if (code === 'FINISHED') {
                return statusRes;
            }
            if (code === 'ERROR' || code === 'EXPIRED') {
                throw new AppError(
                    `Instagram Reel container processing failed (${code}): ${statusRes?.status || 'unknown error'}`,
                    502
                );
            }
            if (attempt < maxAttempts && intervalMs > 0) {
                await sleep(intervalMs);
            }
        }
        throw new AppError('Instagram Reel container processing timed out before FINISHED', 504);
    },

    /**
     * Instagram Reel: create REELS container, poll until FINISHED, then publish.
     */
    publishInstagramReel: async ({
        instagramBusinessAccountId,
        pageAccessToken,
        videoUrl,
        caption = '',
        pollIntervalMs = 3500,
        maxPollAttempts = 20
    }) => {
        if (!instagramBusinessAccountId || !pageAccessToken || !videoUrl) {
            throw new AppError('Instagram Reel publishing requires IG account id, token and video url', 400);
        }
        const container = await graphRequest(`/${instagramBusinessAccountId}/media`, {
            method: 'POST',
            params: {
                media_type: 'REELS',
                video_url: videoUrl,
                share_to_feed: 'true',
                caption,
                access_token: pageAccessToken
            }
        });

        await metaProvider.pollInstagramContainerStatus({
            creationId: container.id,
            pageAccessToken,
            maxAttempts: maxPollAttempts,
            intervalMs: pollIntervalMs
        });

        const published = await graphRequest(`/${instagramBusinessAccountId}/media_publish`, {
            method: 'POST',
            params: {
                creation_id: container.id,
                access_token: pageAccessToken
            }
        });
        return { containerId: container.id, publishedId: published.id };
    },

    /**
     * Facebook Page Video: cross-post vertical MP4 reel with product caption.
     */
    publishFacebookVideo: async ({ facebookPageId, pageAccessToken, videoUrl, description = '' }) => {
        if (!facebookPageId || !pageAccessToken || !videoUrl) {
            throw new AppError('Facebook Video publishing requires page id, token and video url', 400);
        }
        const video = await graphRequest(`/${facebookPageId}/videos`, {
            method: 'POST',
            params: {
                file_url: videoUrl,
                description,
                access_token: pageAccessToken
            }
        });
        return { videoId: video.id };
    },

    /**
     * Instagram Private Reply / DM via /{ig-user-id}/messages.
     * Supports comment_id (for comment triggers) or recipientId (for Story replies / DMs).
     */
    sendInstagramDm: async ({
        instagramBusinessAccountId,
        pageAccessToken,
        commentId = '',
        recipientId = '',
        message
    }) => {
        if (!instagramBusinessAccountId || !pageAccessToken || !message) {
            throw new AppError('Instagram DM requires IG account id, token and message', 400);
        }
        if (!commentId && !recipientId) {
            throw new AppError('Instagram DM requires commentId or recipientId', 400);
        }
        const recipient = commentId ? { comment_id: commentId } : { id: recipientId };
        return graphRequest(`/${instagramBusinessAccountId}/messages`, {
            method: 'POST',
            params: { access_token: pageAccessToken },
            body: {
                recipient,
                message: { text: message }
            }
        });
    },

    /**
     * Facebook Page Story: upload unpublished photo, then create a photo story.
     */
    publishFacebookStory: async ({ facebookPageId, pageAccessToken, imageUrl }) => {
        if (!facebookPageId || !pageAccessToken || !imageUrl) {
            throw new AppError('Facebook publishing requires page id, token and image url', 400);
        }
        const photo = await graphRequest(`/${facebookPageId}/photos`, {
            method: 'POST',
            params: {
                url: imageUrl,
                published: 'false',
                access_token: pageAccessToken
            }
        });
        const story = await graphRequest(`/${facebookPageId}/photo_stories`, {
            method: 'POST',
            params: {
                photo_id: photo.id,
                access_token: pageAccessToken
            }
        });
        return { photoId: photo.id, storyId: story.id || story.post_id };
    }
};
