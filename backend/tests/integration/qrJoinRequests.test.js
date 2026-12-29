import test from 'node:test';
import assert from 'node:assert';
import mongoose from 'mongoose';
import { env } from '../../src/config/env.js';
import { workspaceService } from '../../src/modules/workspaces/workspace.service.js';
import { Workspace } from '../../src/modules/workspaces/workspace.model.js';
import { Membership } from '../../src/modules/workspaces/membership.model.js';
import { User } from '../../src/modules/users/user.model.js';
import { JoinRequest } from '../../src/modules/workspaces/joinRequest.model.js';

const TEST_DB_URI = env.MONGODB_URI || 'mongodb://localhost:27017/flowmind';

test.before(async () => {
    if (mongoose.connection.readyState === 0) {
        await mongoose.connect(TEST_DB_URI);
    }
});

test.after(async () => {
    if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
    }
});

test('QR & JOIN REQUEST FLOW: Scan, Submit Join Request, Owner Approves & Assigns Role', async () => {
    // 1. Setup Owner and Workspace
    const owner = await User.create({
        name: 'Rahul Owner',
        email: `rahul.${Date.now()}@electronics.com`,
        password: 'hashedpassword',
        role: 'owner'
    });

    const slug = `rahul-electronics-${Date.now()}`;
    const workspace = await Workspace.create({
        name: 'Rahul Electronics',
        slug,
        ownerId: owner._id
    });

    await Membership.create({
        workspaceId: workspace._id,
        userId: owner._id,
        role: 'owner',
        category: 'Operations',
        permissions: ['*']
    });

    // 2. Employee scans QR code -> Reads public company info by slug
    const publicInfo = await workspaceService.getPublicBySlugOrId(slug);
    assert.strictEqual(publicInfo.name, 'Rahul Electronics');
    assert.strictEqual(publicInfo.slug, slug);

    // 3. New employee Amit signs up
    const employee = await User.create({
        name: 'Amit Sharma',
        email: `amit.${Date.now()}@gmail.com`,
        password: 'hashedpassword',
        role: 'member'
    });

    // 4. Employee submits Join Request with requestedCategory 'Sales'
    const joinSubmission = await workspaceService.submitJoinRequest(employee._id, slug, {
        requestedCategory: 'Sales',
        note: 'Joined as sales executive'
    });

    assert.ok(joinSubmission.request);
    assert.strictEqual(joinSubmission.request.status, 'pending');
    assert.strictEqual(joinSubmission.request.requestedCategory, 'Sales');

    // 5. Employee checks own status
    const statusBefore = await workspaceService.getMyJoinRequest(employee._id, slug);
    assert.strictEqual(statusBefore.isMember, false);
    assert.strictEqual(statusBefore.request.status, 'pending');

    // 6. Owner views pending Join Requests
    const pendingList = await workspaceService.listJoinRequests(workspace._id, owner._id);
    assert.ok(pendingList.length >= 1);
    const reqItem = pendingList.find((r) => r.userId._id.toString() === employee._id.toString());
    assert.ok(reqItem);
    assert.strictEqual(reqItem.requestedCategory, 'Sales');

    // 7. Owner approves request and assigns role 'sales' & category 'Sales'
    const approval = await workspaceService.approveJoinRequest(workspace._id, reqItem._id, owner._id, {
        role: 'sales',
        category: 'Sales'
    });

    assert.strictEqual(approval.request.status, 'approved');
    // System role is always 'employee' — department is stored separately in category.
    assert.strictEqual(approval.membership.role, 'employee');
    assert.strictEqual(approval.membership.category, 'Sales');
    assert.ok(approval.membership.permissions.includes('enquiries:view'));

    // 8. Employee verifies membership status now
    const statusAfter = await workspaceService.getMyJoinRequest(employee._id, slug);
    assert.strictEqual(statusAfter.isMember, true);
    assert.strictEqual(statusAfter.role, 'employee');
    assert.strictEqual(statusAfter.category, 'Sales');
});

