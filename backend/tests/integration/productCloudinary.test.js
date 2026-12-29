import test from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { createApp } from '../../src/app.js';
import { env } from '../../src/config/env.js';
import { cloudinaryService } from '../../src/config/cloudinary.js';
import { User } from '../../src/modules/users/user.model.js';
import { Workspace } from '../../src/modules/workspaces/workspace.model.js';
import { Membership } from '../../src/modules/workspaces/membership.model.js';
import { Product } from '../../src/modules/products/product.model.js';
import { AutoStoryLog } from '../../src/modules/autostory/autoStory.model.js';
import { autoStoryService } from '../../src/modules/autostory/autoStory.service.js';
import { storeService } from '../../src/modules/store/store.service.js';
import { metaProvider } from '../../src/modules/autostory/meta.provider.js';
import { credentialVault } from '../../src/modules/integrations/credentialVault.js';
import { aiProvider } from '../../src/integrations/ai.provider.js';

const TEST_DB_URI = env.MONGODB_URI || 'mongodb://localhost:27017/flowmind';
let server;
let baseUrl;
let owner;
let ownerToken;
let workspace;

const makeToken = (user) =>
    jwt.sign(
        { id: user._id.toString(), email: user.email, name: user.name, role: user.role },
        env.JWT_SECRET,
        { expiresIn: '1h' }
    );

test.before(async () => {
    if (mongoose.connection.readyState === 0) {
        await mongoose.connect(TEST_DB_URI);
    }

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api/v1`;

    const suffix = Date.now();
    owner = await User.create({
        name: 'Cloudinary Owner',
        email: `cld.owner.${suffix}@cld.autobiz.test`,
        password: 'hashedpassword123',
        role: 'owner',
        status: 'active'
    });
    workspace = await Workspace.create({
        name: 'Cloudinary Test Store',
        slug: `cld-org-${suffix}`,
        ownerId: owner._id
    });
    await Membership.create({
        workspaceId: workspace._id,
        userId: owner._id,
        role: 'owner',
        category: 'Operations',
        permissions: ['*'],
        membershipStatus: 'active'
    });
    ownerToken = makeToken(owner);
});

test.after(async () => {
    if (mongoose.connection.readyState === 1) {
        const wsIds = workspace ? [workspace._id] : [];
        if (wsIds.length) {
            await Promise.all([
                AutoStoryLog.deleteMany({ workspaceId: { $in: wsIds } }),
                Product.deleteMany({ workspaceId: { $in: wsIds } }),
                Membership.deleteMany({ workspaceId: { $in: wsIds } }),
                Workspace.deleteMany({ _id: { $in: wsIds } })
            ]);
        }
        if (owner?._id) {
            await User.deleteOne({ _id: owner._id });
        }
    }
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
    }
});

test('POST /products uploads multipart image to Cloudinary and coerces booleans', async () => {
    const origUpload = cloudinaryService.uploadImageBuffer;
    const origDelete = cloudinaryService.deleteImage;
    let uploadCall = null;
    const deletedIds = [];

    cloudinaryService.uploadImageBuffer = async (buffer, opts) => {
        uploadCall = { bufferSize: buffer.length, opts };
        return {
            secureUrl: `https://res.cloudinary.com/demo/image/upload/v1/${opts.folder}/${opts.publicId}.jpg`,
            publicId: `${opts.folder}/${opts.publicId}`
        };
    };
    cloudinaryService.deleteImage = async (publicId) => {
        deletedIds.push(publicId);
        return true;
    };

    try {
        const fd = new FormData();
        fd.append('name', 'Uploaded Smart AC');
        fd.append('price', '35999');
        fd.append('category', 'Appliances');
        fd.append('isAvailable', 'false');
        fd.append('includeInAutoStory', 'true');
        fd.append('postStoryNow', 'false');
        fd.append('image', new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])], { type: 'image/png' }), 'ac.png');

        const res = await fetch(`${baseUrl}/products`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${ownerToken}`,
                'X-Workspace-Id': workspace._id.toString()
            },
            body: fd
        });

        assert.strictEqual(res.status, 201);
        const body = await res.json();
        assert.strictEqual(body.status, 'success');
        assert.strictEqual(body.data.storyStatus, 'skipped');
        assert.ok(body.data.product.imageUrl.includes('res.cloudinary.com/demo/image/upload'));
        assert.ok(body.data.product.imagePublicId.startsWith('autobiz/products/'));
        assert.strictEqual(body.data.product.isAvailable, false);
        assert.strictEqual(body.data.product.includeInAutoStory, true);
        assert.strictEqual(uploadCall.opts.folder, 'autobiz/products');
        assert.ok(uploadCall.bufferSize > 0);

        const productId = body.data.product._id;
        const firstPublicId = body.data.product.imagePublicId;

        // PATCH replacement with another image should delete old publicId
        cloudinaryService.uploadImageBuffer = async (_buffer, opts) => ({
            secureUrl: 'https://res.cloudinary.com/demo/image/upload/v2/autobiz/products/replaced.jpg',
            publicId: `${opts.folder}/${opts.publicId}_v2`
        });

        const patchFd = new FormData();
        patchFd.append('image', new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' }), 'ac2.jpg');
        const patchRes = await fetch(`${baseUrl}/products/${productId}`, {
            method: 'PATCH',
            headers: {
                Authorization: `Bearer ${ownerToken}`,
                'X-Workspace-Id': workspace._id.toString()
            },
            body: patchFd
        });
        assert.strictEqual(patchRes.status, 200);
        const patchBody = await patchRes.json();
        assert.ok(deletedIds.includes(firstPublicId));

        // DELETE removes remaining publicId best-effort
        const delRes = await fetch(`${baseUrl}/products/${productId}`, {
            method: 'DELETE',
            headers: {
                Authorization: `Bearer ${ownerToken}`,
                'X-Workspace-Id': workspace._id.toString()
            }
        });
        assert.strictEqual(delRes.status, 200);
        assert.ok(deletedIds.includes(patchBody.data.product.imagePublicId));
    } finally {
        cloudinaryService.uploadImageBuffer = origUpload;
        cloudinaryService.deleteImage = origDelete;
    }
});

test('POST /products rejects invalid mime type (400) and oversized file > 5MB (400)', async () => {
    const badTypeFd = new FormData();
    badTypeFd.append('name', 'Bad Type Product');
    badTypeFd.append('price', '500');
    badTypeFd.append('image', new Blob(['hello world'], { type: 'text/plain' }), 'notes.txt');

    const badTypeRes = await fetch(`${baseUrl}/products`, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${ownerToken}`,
            'X-Workspace-Id': workspace._id.toString()
        },
        body: badTypeFd
    });
    assert.strictEqual(badTypeRes.status, 400);

    const tooBigFd = new FormData();
    tooBigFd.append('name', 'Oversized Image Product');
    tooBigFd.append('price', '500');
    const bigBuffer = Buffer.alloc(5 * 1024 * 1024 + 64, 1);
    tooBigFd.append('image', new Blob([bigBuffer], { type: 'image/jpeg' }), 'huge.jpg');

    const tooBigRes = await fetch(`${baseUrl}/products`, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${ownerToken}`,
            'X-Workspace-Id': workspace._id.toString()
        },
        body: tooBigFd
    });
    assert.strictEqual(tooBigRes.status, 400);
});

test('Missing Cloudinary config returns 503 only when image upload is requested, JSON fallback still returns 201', async () => {
    const origIsConfigured = cloudinaryService.isCloudinaryConfigured;
    cloudinaryService.isCloudinaryConfigured = () => false;

    try {
        // JSON request succeeds cleanly without Cloudinary
        const jsonRes = await fetch(`${baseUrl}/products`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${ownerToken}`,
                'X-Workspace-Id': workspace._id.toString()
            },
            body: JSON.stringify({
                name: 'JSON Fallback TV',
                price: 22999,
                imageUrl: 'https://example.com/tv.jpg',
                postStoryNow: false
            })
        });
        assert.strictEqual(jsonRes.status, 201);
        const jsonBody = await jsonRes.json();
        assert.strictEqual(jsonBody.data.product.imageUrl, 'https://example.com/tv.jpg');
        assert.strictEqual(jsonBody.data.storyStatus, 'skipped');

        // Multipart file upload fails with 503 when unconfigured
        const fileFd = new FormData();
        fileFd.append('name', 'Should Fail 503');
        fileFd.append('price', '1999');
        fileFd.append('image', new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }), 'test.png');

        const failRes = await fetch(`${baseUrl}/products`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${ownerToken}`,
                'X-Workspace-Id': workspace._id.toString()
            },
            body: fileFd
        });
        assert.strictEqual(failRes.status, 503);
    } finally {
        cloudinaryService.isCloudinaryConfigured = origIsConfigured;
    }
});

test('postStoryNow returns not_connected when Meta disconnected, queued when connected, and logs non-blocking error', async () => {
    // 1. Not connected
    const resNotConn = await fetch(`${baseUrl}/products`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${ownerToken}`,
            'X-Workspace-Id': workspace._id.toString()
        },
        body: JSON.stringify({
            name: 'No Meta Fridge',
            price: 18500,
            postStoryNow: true
        })
    });
    assert.strictEqual(resNotConn.status, 201);
    const bodyNotConn = await resNotConn.json();
    assert.strictEqual(bodyNotConn.data.storyStatus, 'not_connected');

    // 2. Connected -> queued; background failure writes AutoStoryLog without blocking product creation
    const encrypted = credentialVault.storeSecret('dummy-page-token');
    await Workspace.updateOne(
        { _id: workspace._id },
        {
            $set: {
                'autoStorySettings.metaCredentials': {
                    status: 'connected',
                    encryptedPageAccessToken: encrypted,
                    instagramBusinessAccountId: 'ig-123',
                    facebookPageId: 'fb-456'
                }
            }
        }
    );

    const origPostStoryNow = autoStoryService.postStoryNow;
    autoStoryService.postStoryNow = async () => {
        throw new Error('Simulated background Meta outage');
    };

    try {
        const resQueued = await fetch(`${baseUrl}/products`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${ownerToken}`,
                'X-Workspace-Id': workspace._id.toString()
            },
            body: JSON.stringify({
                name: 'Queued Meta Cooler',
                price: 9500,
                postStoryNow: true
            })
        });
        assert.strictEqual(resQueued.status, 201);
        const bodyQueued = await resQueued.json();
        assert.strictEqual(bodyQueued.data.storyStatus, 'queued');

        // Give the fire-and-forget catch handler a tick to flush AutoStoryLog
        await new Promise((r) => setTimeout(r, 100));
        const errLog = await AutoStoryLog.findOne({
            workspaceId: workspace._id,
            productId: bodyQueued.data.product._id
        }).lean();
        assert.ok(errLog, 'Expected background AutoStoryLog error entry');
        assert.strictEqual(errLog.status, 'error');
        assert.strictEqual(errLog.trigger, 'manual');
        assert.ok(errLog.message.includes('Simulated background Meta outage'));
    } finally {
        autoStoryService.postStoryNow = origPostStoryNow;
        await Workspace.updateOne(
            { _id: workspace._id },
            { $set: { 'autoStorySettings.metaCredentials': { status: 'disconnected' } } }
        );
    }
});

test('autoStoryService.publishForProduct uploads to Cloudinary, caches storyImageUrl, and falls back to absoluteUrl on failure', async () => {
    const product = await Product.create({
        workspaceId: workspace._id,
        name: 'Story Cache Product',
        price: 12000,
        category: 'Electronics'
    });

    const origGetStoryImage = storeService.getStoryImageUrl;
    const origIsConf = cloudinaryService.isCloudinaryConfigured;
    const origUploadFile = cloudinaryService.uploadImageFile;
    const origPublishIg = metaProvider.publishInstagramStory;
    const origPublishFb = metaProvider.publishFacebookStory;

    let storyGenCalls = 0;
    let cldStoryCalls = 0;
    let sentIgUrl = '';

    storeService.getStoryImageUrl = async (slug, id) => {
        storyGenCalls += 1;
        return {
            absoluteUrl: `http://localhost:5000/uploads/stories/story-${slug}-${id}.jpg`,
            localPath: `D:\\tmp\\story-${id}.jpg`
        };
    };
    metaProvider.publishInstagramStory = async ({ imageUrl }) => {
        sentIgUrl = imageUrl;
        return { id: 'ig-story-1' };
    };
    metaProvider.publishFacebookStory = async () => ({ id: 'fb-story-1' });

    const encrypted = credentialVault.storeSecret('dummy-token');
    const wsMock = {
        _id: workspace._id,
        name: workspace.name,
        slug: workspace.slug,
        autoStorySettings: {
            postToInstagram: true,
            postToFacebook: false,
            metaCredentials: {
                status: 'connected',
                encryptedPageAccessToken: encrypted,
                instagramBusinessAccountId: 'ig-123'
            }
        }
    };

    try {
        // First publish -> uploads localPath to Cloudinary & caches storyImageUrl
        cloudinaryService.isCloudinaryConfigured = () => true;
        cloudinaryService.uploadImageFile = async (_localPath, opts) => {
            cldStoryCalls += 1;
            return {
                secureUrl: `https://res.cloudinary.com/demo/image/upload/v1/${opts.folder}/${opts.publicId}.jpg`,
                publicId: `${opts.folder}/${opts.publicId}`
            };
        };

        const res1 = await autoStoryService.publishForProduct(wsMock, product, { trigger: 'manual' });
        assert.strictEqual(res1.status, 'success');
        assert.ok(sentIgUrl.includes('res.cloudinary.com/demo/image/upload/v1/autobiz/stories/'));
        assert.strictEqual(storyGenCalls, 1);
        assert.strictEqual(cldStoryCalls, 1);

        // Second publish without product edit -> reuses cached storyImageUrl (0 new Sharp/Cloudinary calls)
        sentIgUrl = '';
        await autoStoryService.publishForProduct(wsMock, product, { trigger: 'auto' });
        assert.strictEqual(storyGenCalls, 1);
        assert.strictEqual(cldStoryCalls, 1);
        assert.ok(sentIgUrl.includes('res.cloudinary.com/demo/image/upload/v1/autobiz/stories/'));

        // Failure case on uncached product -> falls back cleanly to local absoluteUrl
        const freshProd = await Product.create({
            workspaceId: workspace._id,
            name: 'Fallback Story Product',
            price: 4999
        });
        cloudinaryService.uploadImageFile = async () => {
            throw new Error('Cloudinary temporary failure');
        };
        const resFallback = await autoStoryService.publishForProduct(wsMock, freshProd, { trigger: 'manual' });
        assert.strictEqual(resFallback.status, 'success');
        assert.ok(resFallback.imageUrl.startsWith('http://localhost:5000/uploads/stories/'));
    } finally {
        storeService.getStoryImageUrl = origGetStoryImage;
        cloudinaryService.isCloudinaryConfigured = origIsConf;
        cloudinaryService.uploadImageFile = origUploadFile;
        metaProvider.publishInstagramStory = origPublishIg;
        metaProvider.publishFacebookStory = origPublishFb;
    }
});

test('POST /products/ai-analyze-image returns auto-filled name, category & description (Gemini + fallback)', async () => {
    const origAnalyze = aiProvider.analyzeImageJson;

    try {
        aiProvider.analyzeImageJson = async () => ({
            data: {
                name: 'Samsung Split Inverter AC',
                category: 'Appliances',
                description: 'Energy-efficient 5-star split AC with fast turbo cooling.'
            },
            source: 'gemini'
        });

        const fd = new FormData();
        fd.append(
            'image',
            new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])], { type: 'image/png' }),
            'samsung_ac.png'
        );
        const res1 = await fetch(`${baseUrl}/products/ai-analyze-image`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${ownerToken}`,
                'X-Workspace-Id': workspace._id.toString()
            },
            body: fd
        });
        assert.strictEqual(res1.status, 200);
        const b1 = await res1.json();
        assert.strictEqual(b1.data.name, 'Samsung Split Inverter AC');
        assert.strictEqual(b1.data.category, 'Appliances');
        assert.ok(b1.data.description.includes('split AC'));

        // Fallback when Gemini is unavailable
        aiProvider.analyzeImageJson = async () => ({ data: null, source: 'mock' });
        const fd2 = new FormData();
        fd2.append(
            'image',
            new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])], { type: 'image/png' }),
            'sony-smart-led-tv.png'
        );
        const res2 = await fetch(`${baseUrl}/products/ai-analyze-image`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${ownerToken}`,
                'X-Workspace-Id': workspace._id.toString()
            },
            body: fd2
        });
        assert.strictEqual(res2.status, 200);
        const b2 = await res2.json();
        assert.strictEqual(b2.data.name, 'Sony Smart Led Tv');
        assert.strictEqual(b2.data.source, 'mock');
    } finally {
        aiProvider.analyzeImageJson = origAnalyze;
    }
});

test('Consecutive product creation queues Story & Reel for each product and marks expired Meta tokens cleanly', async () => {
    const encrypted = credentialVault.storeSecret('dummy-page-token');
    await Workspace.updateOne(
        { _id: workspace._id },
        {
            $set: {
                'autoStorySettings.metaCredentials': {
                    status: 'connected',
                    encryptedPageAccessToken: encrypted,
                    instagramBusinessAccountId: 'ig-123',
                    facebookPageId: 'fb-456'
                }
            }
        }
    );

    const origPostStoryNow = autoStoryService.postStoryNow;
    const triggeredIds = [];
    autoStoryService.postStoryNow = async (_wsId, pid) => {
        triggeredIds.push(String(pid));
        return { status: 'success', storyPosted: true, reelPosted: true };
    };

    try {
        for (const title of ['First Consecutive Item', 'Second Consecutive Item']) {
            const r = await fetch(`${baseUrl}/products`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${ownerToken}`,
                    'X-Workspace-Id': workspace._id.toString()
                },
                body: JSON.stringify({ name: title, price: 4999, postStoryNow: true })
            });
            assert.strictEqual(r.status, 201);
            const j = await r.json();
            assert.strictEqual(j.data.storyStatus, 'queued');
        }
        await new Promise((r) => setTimeout(r, 50));
        assert.strictEqual(triggeredIds.length, 2, 'Both consecutive products must trigger Story & Reel');
    } finally {
        autoStoryService.postStoryNow = origPostStoryNow;
    }

    // Expired Meta token sets status = 'error' so next create returns token_expired
    const origGetStoryImage = storeService.getStoryImageUrl;
    const origPublishIg = metaProvider.publishInstagramStory;
    const origPublishFb = metaProvider.publishFacebookStory;
    const origIsConf = cloudinaryService.isCloudinaryConfigured;
    storeService.getStoryImageUrl = async () => ({ absoluteUrl: 'http://localhost:5000/s.jpg', localPath: 'D:\\tmp\\s.jpg' });
    cloudinaryService.isCloudinaryConfigured = () => false;
    metaProvider.publishInstagramStory = async () => {
        throw new Error('Meta API: Error validating access token: Session has expired');
    };
    metaProvider.publishFacebookStory = async () => {
        throw new Error('Meta API: Error validating access token: Session has expired');
    };

    try {
        const pExp = await Product.create({ workspaceId: workspace._id, name: 'Expired Check Prod', price: 1200 });
        const wsLive = await Workspace.findById(workspace._id);
        await autoStoryService.publishForProduct(wsLive, pExp, { trigger: 'manual' });
        const wsAfter = await Workspace.findById(workspace._id).lean();
        assert.strictEqual(wsAfter.autoStorySettings.metaCredentials.status, 'error');

        const rAfter = await fetch(`${baseUrl}/products`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${ownerToken}`,
                'X-Workspace-Id': workspace._id.toString()
            },
            body: JSON.stringify({ name: 'After Expiry Prod', price: 2200, postStoryNow: true })
        });
        assert.strictEqual(rAfter.status, 201);
        const jAfter = await rAfter.json();
        assert.strictEqual(jAfter.data.storyStatus, 'token_expired');
    } finally {
        storeService.getStoryImageUrl = origGetStoryImage;
        metaProvider.publishInstagramStory = origPublishIg;
        metaProvider.publishFacebookStory = origPublishFb;
        cloudinaryService.isCloudinaryConfigured = origIsConf;
        await Workspace.updateOne(
            { _id: workspace._id },
            { $set: { 'autoStorySettings.metaCredentials': { status: 'not_connected' } } }
        );
    }
});
