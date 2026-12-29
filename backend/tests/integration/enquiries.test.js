import test from 'node:test';
import assert from 'node:assert';
import mongoose from 'mongoose';
import { env } from '../../src/config/env.js';
import { enquiryService } from '../../src/modules/enquiries/enquiry.service.js';
import { Enquiry } from '../../src/modules/enquiries/enquiry.model.js';
import { Membership } from '../../src/modules/workspaces/membership.model.js';
import { User } from '../../src/modules/users/user.model.js';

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

test('ENQUIRIES: Production enquiry creation classifies into Sales category and persists', async () => {
    const ws = new mongoose.Types.ObjectId();
    const user = new mongoose.Types.ObjectId();

    const enquiry = await enquiryService.create(ws.toString(), {
        name: 'Aman Gupta',
        email: 'aman@example.com',
        phone: '+91 98765 12345',
        company: 'Gupta Enterprises',
        subject: 'Price inquiry for Samsung 55 inch TV',
        message: 'Mujhe Samsung TV ki price janni hai aur bulk order discount chahiye.',
        priority: 'high'
    }, user.toString(), 'Admin');

    assert.ok(enquiry._id);
    assert.strictEqual(enquiry.category, 'Sales');
    assert.strictEqual(enquiry.source, 'manual');
    assert.strictEqual(enquiry.status, 'new');
    assert.strictEqual(enquiry.name, 'Aman Gupta');
    assert.strictEqual(enquiry.notes.length, 1);
});

test('ENQUIRIES: Status counts reflect accurate database figures', async () => {
    const ws = new mongoose.Types.ObjectId();

    await Enquiry.create([
        { workspaceId: ws, name: 'C1', email: 'c1@test.com', message: 'M1', status: 'new' },
        { workspaceId: ws, name: 'C2', email: 'c2@test.com', message: 'M2', status: 'in_progress' },
        { workspaceId: ws, name: 'C3', email: 'c3@test.com', message: 'M3', status: 'resolved' },
        { workspaceId: ws, name: 'C4', email: 'c4@test.com', message: 'M4', status: 'resolved' }
    ]);

    const counts = await enquiryService.getCounts(ws.toString());
    assert.strictEqual(counts.all, 4);
    assert.strictEqual(counts.new, 1);
    assert.strictEqual(counts.in_progress, 1);
    assert.strictEqual(counts.resolved, 2);
});

test('ENQUIRIES: Status lifecycle transition from new to in_progress to resolved', async () => {
    const ws = new mongoose.Types.ObjectId();
    const user = new mongoose.Types.ObjectId();

    const enquiry = await Enquiry.create({
        workspaceId: ws,
        name: 'Vikas Roy',
        email: 'vikas@test.com',
        message: 'Need help with login',
        status: 'new'
    });

    // Update to in_progress
    const inProgress = await enquiryService.updateStatus(enquiry._id.toString(), ws.toString(), 'in_progress', user.toString(), 'Agent');
    assert.strictEqual(inProgress.status, 'in_progress');

    // Update to resolved
    const resolved = await enquiryService.updateStatus(enquiry._id.toString(), ws.toString(), 'resolved', user.toString(), 'Agent');
    assert.strictEqual(resolved.status, 'resolved');
    assert.ok(resolved.resolvedAt);
});

test('ENQUIRIES: Employee assignment verifies workspace membership', async () => {
    const ws = new mongoose.Types.ObjectId();
    const currentUserId = new mongoose.Types.ObjectId();

    // Legitimate member
    const memberUser = await User.create({
        name: 'Support Agent Bob',
        email: `bob_${Date.now()}@test.com`,
        password: 'Password123!',
        role: 'member'
    });
    await Membership.create({
        workspaceId: ws,
        userId: memberUser._id,
        role: 'member'
    });

    const enquiry = await Enquiry.create({
        workspaceId: ws,
        name: 'Customer Dave',
        email: 'dave@test.com',
        subject: 'Return order',
        message: 'Want to return parcel',
        priority: 'high'
    });

    // Assigning to stranger outside workspace fails
    const strangerId = new mongoose.Types.ObjectId();
    await assert.rejects(
        async () => {
            await enquiryService.assign(enquiry._id.toString(), ws.toString(), strangerId.toString(), currentUserId.toString());
        },
        /Assigned user is not an active member of this workspace/
    );

    // Assigning to valid member succeeds and links a task
    const assigned = await enquiryService.assign(
        enquiry._id.toString(),
        ws.toString(),
        memberUser._id.toString(),
        currentUserId.toString(),
        'Admin'
    );
    assert.ok(assigned.assignedTo);
    assert.ok(assigned.taskId);
});

test('ENQUIRIES: Server pagination and search work accurately', async () => {
    const ws = new mongoose.Types.ObjectId();

    await Enquiry.create([
        { workspaceId: ws, name: 'Suresh Raina', email: 'suresh@test.com', subject: 'Invoice query', message: 'Invoice 101' },
        { workspaceId: ws, name: 'Rohit Sharma', email: 'rohit@test.com', subject: 'Delivery delay', message: 'Courier status' },
        { workspaceId: ws, name: 'Virat Kohli', email: 'virat@test.com', subject: 'Product support', message: 'Config issue' }
    ]);

    const searchResult = await enquiryService.list(ws.toString(), { search: 'Rohit' });
    assert.strictEqual(searchResult.enquiries.length, 1);
    assert.strictEqual(searchResult.enquiries[0].name, 'Rohit Sharma');

    const paged = await enquiryService.list(ws.toString(), { page: 1, limit: 2 });
    assert.strictEqual(paged.enquiries.length, 2);
    assert.strictEqual(paged.pagination.total, 3);
    assert.strictEqual(paged.pagination.pages, 2);
});

test('ENQUIRIES: Tenant isolation - User cannot access enquiry of another workspace', async () => {
    const ws1 = new mongoose.Types.ObjectId();
    const ws2 = new mongoose.Types.ObjectId();

    const enquiry1 = await Enquiry.create({
        workspaceId: ws1,
        name: 'Private Client',
        email: 'client@ws1.com',
        message: 'Confidential lead'
    });

    // Access from ws2 must be rejected with 404
    await assert.rejects(
        async () => {
            await enquiryService.getById(enquiry1._id.toString(), ws2.toString());
        },
        /Enquiry not found/
    );

    await assert.rejects(
        async () => {
            await enquiryService.updateStatus(enquiry1._id.toString(), ws2.toString(), 'resolved', new mongoose.Types.ObjectId().toString());
        },
        /Enquiry not found/
    );
});

test('ENQUIRIES: Department role-based scoping filters queries to relevant category', async () => {
    const ws = new mongoose.Types.ObjectId();
    const salesEmp = new mongoose.Types.ObjectId();
    const supportEmp = new mongoose.Types.ObjectId();

    await Enquiry.create([
        { workspaceId: ws, name: 'Lead 1', email: 'l1@test.com', message: 'Laptop inquiry', category: 'Sales' },
        { workspaceId: ws, name: 'Lead 2', email: 'l2@test.com', message: 'Assigned to sales emp', category: 'Others', assignedTo: salesEmp },
        { workspaceId: ws, name: 'Ticket 1', email: 't1@test.com', message: 'Product not charging', category: 'Support' },
        { workspaceId: ws, name: 'Dispatch 1', email: 'd1@test.com', message: 'Track courier delivery', category: 'Delivery' }
    ]);

    // Sales role sees Sales category and assigned items
    const salesView = await enquiryService.list(ws.toString(), {}, salesEmp.toString(), 'sales');
    assert.strictEqual(salesView.enquiries.length, 2);

    // Support role sees Support category
    const supportView = await enquiryService.list(ws.toString(), {}, supportEmp.toString(), 'support');
    assert.strictEqual(supportView.enquiries.length, 1);
    assert.strictEqual(supportView.enquiries[0].category, 'Support');

    // Owner sees all items
    const ownerView = await enquiryService.list(ws.toString(), {}, new mongoose.Types.ObjectId().toString(), 'owner');
    assert.strictEqual(ownerView.enquiries.length, 4);
});
