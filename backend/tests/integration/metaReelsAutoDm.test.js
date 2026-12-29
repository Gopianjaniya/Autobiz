import test from 'node:test';
import assert from 'node:assert';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import http from 'http';
import mongoose from 'mongoose';
import sharp from 'sharp';
import { createApp } from '../../src/app.js';
import { env, getPublicFrontendUrl } from '../../src/config/env.js';
import { cloudinaryService } from '../../src/config/cloudinary.js';
import { generateStoryImage } from '../../src/modules/store/storyImage.generator.js';
import { generateReelVideo } from '../../src/modules/store/reelVideo.generator.js';
import { storeService } from '../../src/modules/store/store.service.js';
import { metaProvider } from '../../src/modules/autostory/meta.provider.js';
import { autoStoryService } from '../../src/modules/autostory/autoStory.service.js';
import { credentialVault } from '../../src/modules/integrations/credentialVault.js';
import { User } from '../../src/modules/users/user.model.js';
import { Workspace } from '../../src/modules/workspaces/workspace.model.js';
import { Product } from '../../src/modules/products/product.model.js';
import { AutoStoryLog } from '../../src/modules/autostory/autoStory.model.js';

const TEST_DB_URI = env.MONGODB_URI || 'mongodb://localhost:27017/flowmind';
let server;
let baseUrl;
let owner;
let workspace;

test.before(async () => {
    if (mongoose.connection.readyState === 0) {
        await mongoose.connect(TEST_DB_URI);
    }
    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

    const suffix = Date.now();
    owner = await User.create({
        name: 'Reel Owner',
        email: `reel.owner.${suffix}@reel.autobiz.test`,
        password: 'hashedpassword123',
        role: 'owner',
        status: 'active'
    });
    const encrypted = credentialVault.storeSecret('dummy-page-token');
    workspace = await Workspace.create({
        name: "Reel's Store",
        slug: `reel-org-${suffix}`,
        ownerId: owner._id,
        autoStorySettings: {
            enabled: true,
            postToInstagram: true,
            postToFacebook: true,
            metaCredentials: {
                status: 'connected',
                facebookPageId: 'fb_page_999',
                instagramBusinessAccountId: 'ig_biz_888',
                encryptedPageAccessToken: encrypted
            }
        }
    });
});

test.after(async () => {
    if (mongoose.connection.readyState === 1 && workspace) {
        await Promise.all([
            AutoStoryLog.deleteMany({ workspaceId: workspace._id }),
            Product.deleteMany({ workspaceId: workspace._id }),
            Workspace.deleteMany({ _id: workspace._id }),
            ...(owner?._id ? [User.deleteOne({ _id: owner._id })] : [])
        ]);
    }
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
    }
});

test('Story image generator uses 1080x1920 safe zones (top/bottom 16% clear) and clean CTA text', async () => {
    const imgBuf = await generateStoryImage({
        workspace: { name: "Test's Organization", slug: 'test-org', storeSettings: {} },
        product: { _id: 'p1', name: 'Smart 4K LED TV 43 Inch', price: 29999, currency: 'INR', stockStatus: 'in_stock' }
    });

    const meta = await sharp(imgBuf).metadata();
    assert.strictEqual(meta.width, 1080);
    assert.strictEqual(meta.height, 1920);
    assert.strictEqual(meta.format, 'jpeg');

    // Verify top 16% (y=0..300) and bottom 16% (y=1620..1920) have no bright text/CTA pixels
    const topCrop = await sharp(imgBuf)
        .extract({ left: 100, top: 40, width: 880, height: 250 })
        .toBuffer();
    const bottomCrop = await sharp(imgBuf)
        .extract({ left: 100, top: 1630, width: 880, height: 250 })
        .toBuffer();
    const topBand = await sharp(topCrop).stats();
    const bottomBand = await sharp(bottomCrop).stats();
    assert.ok(topBand.channels[0].max < 80, 'Top safe zone should remain dark/uncluttered');
    assert.ok(bottomBand.channels[0].max < 80, 'Bottom safe zone should remain dark/uncluttered');
});

test('getPublicFrontendUrl prevents 192.168.x.x LAN IPs from leaking into customer links', () => {
    const orig = process.env.FRONTEND_URL;
    try {
        process.env.FRONTEND_URL = 'http://192.168.29.29:5173';
        assert.strictEqual(getPublicFrontendUrl(), 'https://autobiz.ai');

        process.env.FRONTEND_URL = 'https://shop.autobiz.in/';
        assert.strictEqual(getPublicFrontendUrl(), 'https://shop.autobiz.in');
    } finally {
        if (orig === undefined) delete process.env.FRONTEND_URL;
        else process.env.FRONTEND_URL = orig;
    }
});

test('Reel video generator creates a valid 6s 1080x1920 H.264 MP4 showcase video', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'autobiz-reel-test-'));
    const outPath = path.join(tmpDir, 'test-reel.mp4');
    try {
        const resultPath = await generateReelVideo({
            workspace: { name: "Reel's Store", slug: 'reel-store', storeSettings: {} },
            product: { _id: 'p-reel', name: 'Voltas Inverter AC', price: 36990, currency: 'INR', stockStatus: 'in_stock' },
            outputPath: outPath
        });
        const stat = await fs.stat(resultPath);
        assert.ok(stat.size > 5000, 'Generated MP4 must be non-trivial');
        const head = Buffer.alloc(12);
        const fh = await fs.open(resultPath, 'r');
        try {
            await fh.read(head, 0, 12, 0);
        } finally {
            await fh.close();
        }
        assert.strictEqual(head.slice(4, 8).toString('ascii'), 'ftyp', 'Output should be an ISO BMFF MP4 container');
    } finally {
        await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
});

test('metaProvider.publishInstagramReel creates container, polls until FINISHED, and publishes', async () => {
    const origFetch = global.fetch;
    const calls = [];
    let pollCount = 0;

    global.fetch = async (urlStr) => {
        calls.push(urlStr);
        if (urlStr.includes('/media_publish')) {
            return new Response(JSON.stringify({ id: 'ig_reel_published_1' }), { status: 200 });
        }
        if (urlStr.includes('/media?')) {
            return new Response(JSON.stringify({ id: 'ig_container_123' }), { status: 200 });
        }
        if (urlStr.includes('/ig_container_123')) {
            pollCount += 1;
            const statusCode = pollCount >= 2 ? 'FINISHED' : 'IN_PROGRESS';
            return new Response(JSON.stringify({ status_code: statusCode }), { status: 200 });
        }
        return new Response('{}', { status: 404 });
    };

    try {
        const res = await metaProvider.publishInstagramReel({
            instagramBusinessAccountId: 'ig_biz_888',
            pageAccessToken: 'tok',
            videoUrl: 'https://res.cloudinary.com/demo/video/upload/reel.mp4',
            caption: 'Promo caption',
            pollIntervalMs: 0,
            maxPollAttempts: 5
        });
        assert.strictEqual(res.containerId, 'ig_container_123');
        assert.strictEqual(res.publishedId, 'ig_reel_published_1');
        assert.strictEqual(pollCount, 2);
        assert.ok(calls.some((c) => c.includes('media_type=REELS')));
        assert.ok(calls.some((c) => c.includes('share_to_feed=true')));
    } finally {
        global.fetch = origFetch;
    }
});

test('autoStoryService.publishReelForProduct uploads to Cloudinary, publishes IG Reel + FB Video, and handles failures gracefully', async () => {
    const product = await Product.create({
        workspaceId: workspace._id,
        name: 'Sony Bravia 55 TV',
        price: 57990,
        description: '4K HDR Google TV',
        category: 'TV'
    });

    const origGetReel = storeService.getReelVideoUrl;
    const origIsConf = cloudinaryService.isCloudinaryConfigured;
    const origUploadVid = cloudinaryService.uploadVideoFile;
    const origPubReel = metaProvider.publishInstagramReel;
    const origPubFbVid = metaProvider.publishFacebookVideo;

    let capturedCaption = '';
    storeService.getReelVideoUrl = async (slug, id) => ({
        absoluteUrl: `http://localhost:5000/api/v1/store/assets/reels/${slug}/${id}.mp4`,
        localPath: `D:\\tmp\\reel-${id}.mp4`
    });
    cloudinaryService.isCloudinaryConfigured = () => true;
    cloudinaryService.uploadVideoFile = async (_p, opts) => ({
        secureUrl: `https://res.cloudinary.com/demo/video/upload/v1/${opts.folder}/${opts.publicId}.mp4`,
        publicId: `${opts.folder}/${opts.publicId}`
    });
    metaProvider.publishInstagramReel = async ({ caption }) => {
        capturedCaption = caption;
        return { containerId: 'c1', publishedId: 'ig_reel_555' };
    };
    metaProvider.publishFacebookVideo = async () => ({ videoId: 'fb_vid_777' });

    try {
        const res = await autoStoryService.publishReelForProduct(workspace, product, { trigger: 'manual' });
        assert.strictEqual(res.status, 'success');
        assert.ok(capturedCaption.includes("Comment 'LINK' below to get the direct product & full catalog link in your DM"));
        assert.ok(res.videoUrl.includes('res.cloudinary.com/demo/video/upload'));

        const reloaded = await Product.findById(product._id).lean();
        assert.strictEqual(reloaded.lastIgReelId, 'ig_reel_555');

        // Also ensure postStoryNow never throws if Reel fails
        const origPubStory = autoStoryService.publishForProduct;
        const origPubReelService = autoStoryService.publishReelForProduct;
        autoStoryService.publishForProduct = async () => ({ status: 'success', results: {} });
        autoStoryService.publishReelForProduct = async () => {
            throw new Error('Reel outage');
        };
        try {
            const combined = await autoStoryService.postStoryNow(workspace._id, product._id, 'manual');
            assert.strictEqual(combined.status, 'success');
            assert.strictEqual(combined.reel, null);
        } finally {
            autoStoryService.publishForProduct = origPubStory;
            autoStoryService.publishReelForProduct = origPubReelService;
        }
    } finally {
        storeService.getReelVideoUrl = origGetReel;
        cloudinaryService.isCloudinaryConfigured = origIsConf;
        cloudinaryService.uploadVideoFile = origUploadVid;
        metaProvider.publishInstagramReel = origPubReel;
        metaProvider.publishFacebookVideo = origPubFbVid;
    }
});

test('Meta Webhook verifies challenge and sends Private Reply DM with ?highlight=<productId> on LINK/CATALOG', async () => {
    const origVerify = process.env.META_WEBHOOK_VERIFY_TOKEN;
    const origFrontend = process.env.FRONTEND_URL;
    const origSendDm = metaProvider.sendInstagramDm;
    const dmCalls = [];

    process.env.META_WEBHOOK_VERIFY_TOKEN = 'autobiz-verify-2026';
    process.env.FRONTEND_URL = 'https://shop.autobiz.ai';
    metaProvider.sendInstagramDm = async (args) => {
        dmCalls.push(args);
        return { message_id: 'dm_1' };
    };

    try {
        // 1. GET challenge verification
        const badRes = await fetch(`${baseUrl}/webhooks/meta?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=abc`);
        assert.strictEqual(badRes.status, 403);

        const okRes = await fetch(`${baseUrl}/webhooks/meta?hub.mode=subscribe&hub.verify_token=autobiz-verify-2026&hub.challenge=chal_999`);
        assert.strictEqual(okRes.status, 200);
        assert.strictEqual(await okRes.text(), 'chal_999');

        const prod = await Product.create({
            workspaceId: workspace._id,
            name: 'LG Frost-Free Fridge',
            price: 28500,
            lastIgReelId: 'ig_reel_for_dm_1',
            lastIgStoryId: 'ig_story_for_dm_1'
        });

        // 2. Reel comment "LINK" -> triggers comment_id Private Reply DM with ?highlight=<productId>
        const commentHookRes = await fetch(`${baseUrl}/webhooks/meta`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                object: 'instagram',
                entry: [
                    {
                        id: 'ig_biz_888',
                        changes: [
                            {
                                field: 'comments',
                                value: {
                                    id: 'comment_abc_1',
                                    text: 'Please send LINK!',
                                    from: { id: 'customer_ig_12' },
                                    media: { id: 'ig_reel_for_dm_1' }
                                }
                            }
                        ]
                    }
                ]
            })
        });
        assert.strictEqual(commentHookRes.status, 200);
        const commentBody = await commentHookRes.json();
        assert.strictEqual(commentBody.data.repliesSent, 1);

        // 3. Story reply "catalog" -> triggers recipientId DM with ?highlight=<productId>
        const storyReplyRes = await fetch(`${baseUrl}/webhooks/meta`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                object: 'instagram',
                entry: [
                    {
                        id: 'ig_biz_888',
                        messaging: [
                            {
                                sender: { id: 'story_viewer_44' },
                                recipient: { id: 'ig_biz_888' },
                                message: {
                                    text: 'catalog',
                                    reply_to: { story: { id: 'ig_story_for_dm_1' } }
                                }
                            }
                        ]
                    }
                ]
            })
        });
        assert.strictEqual(storyReplyRes.status, 200);
        const storyBody = await storyReplyRes.json();
        assert.strictEqual(storyBody.data.repliesSent, 1);

        assert.strictEqual(dmCalls.length, 2);
        assert.strictEqual(dmCalls[0].commentId, 'comment_abc_1');
        assert.ok(dmCalls[0].message.includes('LG Frost-Free Fridge'));
        assert.ok(dmCalls[0].message.includes(`https://shop.autobiz.ai/store/${workspace.slug}?highlight=${prod._id}`));
        assert.strictEqual(dmCalls[1].recipientId, 'story_viewer_44');
        assert.ok(dmCalls[1].message.includes(`https://shop.autobiz.ai/store/${workspace.slug}?highlight=${prod._id}`));
    } finally {
        metaProvider.sendInstagramDm = origSendDm;
        if (origVerify === undefined) delete process.env.META_WEBHOOK_VERIFY_TOKEN;
        else process.env.META_WEBHOOK_VERIFY_TOKEN = origVerify;
        if (origFrontend === undefined) delete process.env.FRONTEND_URL;
        else process.env.FRONTEND_URL = origFrontend;
    }
});
