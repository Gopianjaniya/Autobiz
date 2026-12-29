import test from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { createApp } from '../../src/app.js';
import { env } from '../../src/config/env.js';
import { User } from '../../src/modules/users/user.model.js';
import { Workspace } from '../../src/modules/workspaces/workspace.model.js';
import { Membership } from '../../src/modules/workspaces/membership.model.js';
import { Enquiry } from '../../src/modules/enquiries/enquiry.model.js';
import { Task } from '../../src/modules/tasks/task.model.js';
import { Product } from '../../src/modules/products/product.model.js';

const TEST_DB_URI = env.MONGODB_URI || 'mongodb://localhost:27017/flowmind';
let server;
let baseUrl;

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
});

test.after(async () => {
    if (mongoose.connection.readyState === 1) {
        const leftover = await Workspace.find({ slug: /^test-org-\d+$/ }).select('_id').lean();
        if (leftover.length > 0) {
            const wsIds = leftover.map((w) => w._id);
            await Promise.all([
                Enquiry.deleteMany({ workspaceId: { $in: wsIds } }),
                Task.deleteMany({ workspaceId: { $in: wsIds } }),
                Product.deleteMany({ workspaceId: { $in: wsIds } }),
                Membership.deleteMany({ workspaceId: { $in: wsIds } }),
                Workspace.deleteMany({ _id: { $in: wsIds } }),
                User.deleteMany({ email: /@autobiz\.test$/ })
            ]);
        }
    }
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
    }
});

test('OWNER vs EMPLOYEE SCOPING & PUBLIC STOREFRONT ENQUIRY FLOW', async () => {
    const suffix = Date.now();
    const owner = await User.create({
        name: 'Test Owner',
        email: `owner.${suffix}@autobiz.test`,
        password: 'hashedpassword123',
        role: 'owner',
        status: 'active'
    });
    const salesEmp = await User.create({
        name: 'Sales Staff',
        email: `sales.${suffix}@autobiz.test`,
        password: 'hashedpassword123',
        role: 'employee',
        status: 'active'
    });
    const supportEmp = await User.create({
        name: 'Support Staff',
        email: `support.${suffix}@autobiz.test`,
        password: 'hashedpassword123',
        role: 'employee',
        status: 'active'
    });

    const orgSlug = `test-org-${suffix}`;
    const workspace = await Workspace.create({
        name: "Test's Organization",
        slug: orgSlug,
        ownerId: owner._id
    });

    await Membership.create([
        { workspaceId: workspace._id, userId: owner._id, role: 'owner', category: 'Operations', permissions: ['*'], membershipStatus: 'active' },
        { workspaceId: workspace._id, userId: salesEmp._id, role: 'employee', category: 'Sales', membershipStatus: 'active' },
        { workspaceId: workspace._id, userId: supportEmp._id, role: 'employee', category: 'Support', membershipStatus: 'active' }
    ]);

    const product = await Product.create({
        workspaceId: workspace._id,
        name: 'Voltas 1.5 Ton 3 Star Split AC',
        price: 32999,
        category: 'Air Conditioners',
        isActive: true,
        isAvailable: true
    });

    // 1. Public storefront quick enquiry by orgSlug saves exact workspaceId (organizationId)
    const pubRes = await fetch(`${baseUrl}/enquiries/public/${orgSlug}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            customerName: 'Store Customer',
            customerPhone: '919876543210',
            productId: product._id.toString(),
            message: 'Best price for Voltas AC?'
        })
    });
    assert.strictEqual(pubRes.status, 201);
    const pubJson = await pubRes.json();
    assert.strictEqual(String(pubJson.data.organizationId), workspace._id.toString());

    // Create enquiries across multiple departments + explicit assignment
    const supportEnq = await Enquiry.create({
        workspaceId: workspace._id,
        name: 'Repair Client',
        email: 'repair@test.com',
        message: 'AC not cooling, repair needed',
        category: 'Support',
        assignedTo: supportEmp._id
    });
    const deliveryEnqAssignedToSales = await Enquiry.create({
        workspaceId: workspace._id,
        name: 'Special Delivery',
        email: 'del@test.com',
        message: 'Urgent parcel drop',
        category: 'Delivery',
        assignedTo: salesEmp._id
    });

    // Create tasks across departments
    await Task.create([
        { workspaceId: workspace._id, title: 'Sales Follow-up', department: 'Sales', status: 'pending' },
        { workspaceId: workspace._id, title: 'Support Visit', department: 'Support', status: 'pending', assignedTo: supportEmp._id },
        { workspaceId: workspace._id, title: 'Assigned Delivery Task', department: 'Delivery', status: 'todo', assignedTo: salesEmp._id }
    ]);

    const ownerToken = makeToken(owner);
    const salesToken = makeToken(salesEmp);
    const supportToken = makeToken(supportEmp);

    // 2. Owner sees ALL enquiries (including public storefront + Support + Delivery)
    const ownerEnqRes = await fetch(`${baseUrl}/enquiries`, {
        headers: { Authorization: `Bearer ${ownerToken}`, 'X-Workspace-Id': workspace._id.toString() }
    });
    assert.strictEqual(ownerEnqRes.status, 200);
    const ownerEnqJson = await ownerEnqRes.json();
    assert.strictEqual(ownerEnqJson.data.enquiries.length, 3);

    // 3. Sales employee sees ONLY Sales enquiries OR items assigned to them (NOT Support)
    const salesEnqRes = await fetch(`${baseUrl}/enquiries`, {
        headers: { Authorization: `Bearer ${salesToken}`, 'X-Workspace-Id': workspace._id.toString() }
    });
    assert.strictEqual(salesEnqRes.status, 200);
    const salesEnqJson = await salesEnqRes.json();
    assert.strictEqual(salesEnqJson.data.enquiries.length, 2);
    assert.ok(!salesEnqJson.data.enquiries.some((e) => e._id === supportEnq._id.toString()));
    assert.ok(salesEnqJson.data.enquiries.some((e) => e._id === deliveryEnqAssignedToSales._id.toString()));

    // 4. Support employee sees ONLY Support enquiry (never Sales or Delivery)
    const supportEnqRes = await fetch(`${baseUrl}/enquiries`, {
        headers: { Authorization: `Bearer ${supportToken}`, 'X-Workspace-Id': workspace._id.toString() }
    });
    assert.strictEqual(supportEnqRes.status, 200);
    const supportEnqJson = await supportEnqRes.json();
    assert.strictEqual(supportEnqJson.data.enquiries.length, 1);
    assert.strictEqual(supportEnqJson.data.enquiries[0].category, 'Support');

    // 5. Owner sees ALL tasks; Sales employee sees only Sales tasks OR assigned to them
    const ownerTasksRes = await fetch(`${baseUrl}/tasks`, {
        headers: { Authorization: `Bearer ${ownerToken}`, 'X-Workspace-Id': workspace._id.toString() }
    });
    assert.strictEqual(ownerTasksRes.status, 200);
    const ownerTasksJson = await ownerTasksRes.json();
    assert.strictEqual(ownerTasksJson.data.tasks.length, 3);

    const salesTasksRes = await fetch(`${baseUrl}/tasks`, {
        headers: { Authorization: `Bearer ${salesToken}`, 'X-Workspace-Id': workspace._id.toString() }
    });
    assert.strictEqual(salesTasksRes.status, 200);
    const salesTasksJson = await salesTasksRes.json();
    assert.strictEqual(salesTasksJson.data.tasks.length, 2);
    assert.ok(!salesTasksJson.data.tasks.some((t) => t.department === 'Support'));

    // 6. Owner reassigns enquiry department + staff; employee cannot reassign
    const empAssignRes = await fetch(`${baseUrl}/enquiries/${supportEnq._id}/assign`, {
        method: 'PATCH',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${salesToken}`,
            'X-Workspace-Id': workspace._id.toString()
        },
        body: JSON.stringify({ category: 'Sales', assignedTo: salesEmp._id.toString() })
    });
    assert.strictEqual(empAssignRes.status, 403);

    const ownerAssignRes = await fetch(`${baseUrl}/enquiries/${supportEnq._id}/assign`, {
        method: 'PATCH',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${ownerToken}`,
            'X-Workspace-Id': workspace._id.toString()
        },
        body: JSON.stringify({ category: 'Delivery', assignedTo: salesEmp._id.toString() })
    });
    assert.strictEqual(ownerAssignRes.status, 200);
    const ownerAssignJson = await ownerAssignRes.json();
    assert.strictEqual(ownerAssignJson.data.enquiry.category, 'Delivery');
    assert.strictEqual(String(ownerAssignJson.data.enquiry.assignedTo._id), salesEmp._id.toString());

    // 7. Sidebar badge counts match role/department-scoped open enquiries & tasks
    const [ownerBadgesRes, salesBadgesRes, supportBadgesRes, ownerEnqNowRes, ownerTasksNowRes, salesTasksNowRes] = await Promise.all([
        fetch(`${baseUrl}/dashboard/sidebar-badges`, {
            headers: { Authorization: `Bearer ${ownerToken}`, 'X-Workspace-Id': workspace._id.toString() }
        }),
        fetch(`${baseUrl}/dashboard/sidebar-badges`, {
            headers: { Authorization: `Bearer ${salesToken}`, 'X-Workspace-Id': workspace._id.toString() }
        }),
        fetch(`${baseUrl}/dashboard/sidebar-badges`, {
            headers: { Authorization: `Bearer ${supportToken}`, 'X-Workspace-Id': workspace._id.toString() }
        }),
        fetch(`${baseUrl}/enquiries`, {
            headers: { Authorization: `Bearer ${ownerToken}`, 'X-Workspace-Id': workspace._id.toString() }
        }),
        fetch(`${baseUrl}/tasks`, {
            headers: { Authorization: `Bearer ${ownerToken}`, 'X-Workspace-Id': workspace._id.toString() }
        }),
        fetch(`${baseUrl}/tasks`, {
            headers: { Authorization: `Bearer ${salesToken}`, 'X-Workspace-Id': workspace._id.toString() }
        })
    ]);
    assert.strictEqual(ownerBadgesRes.status, 200);
    assert.strictEqual(salesBadgesRes.status, 200);
    assert.strictEqual(supportBadgesRes.status, 200);

    const ownerBadges = (await ownerBadgesRes.json()).data;
    const salesBadges = (await salesBadgesRes.json()).data;
    const supportBadges = (await supportBadgesRes.json()).data;
    const ownerEnqNow = (await ownerEnqNowRes.json()).data.enquiries;
    const ownerTasksNow = (await ownerTasksNowRes.json()).data.tasks;
    const salesTasksNow = (await salesTasksNowRes.json()).data.tasks;

    const isOpenEnq = (e) => ['new', 'in_progress', 'reopened'].includes(e.status);
    const isOpenTask = (t) => ['todo', 'pending', 'in_progress', 'review'].includes(t.status);

    assert.deepStrictEqual(ownerBadges, {
        enquiries: ownerEnqNow.filter(isOpenEnq).length,
        tasks: ownerTasksNow.filter(isOpenTask).length
    });
    assert.deepStrictEqual(salesBadges, {
        enquiries: 3,
        tasks: salesTasksNow.filter(isOpenTask).length
    });
    assert.deepStrictEqual(supportBadges, { enquiries: 0, tasks: 1 });

    // Clean up test fixtures created in DB
    await Promise.all([
        Enquiry.deleteMany({ workspaceId: workspace._id }),
        Task.deleteMany({ workspaceId: workspace._id }),
        Product.deleteMany({ workspaceId: workspace._id }),
        Membership.deleteMany({ workspaceId: workspace._id }),
        Workspace.deleteOne({ _id: workspace._id }),
        User.deleteMany({ _id: { $in: [owner._id, salesEmp._id, supportEmp._id] } })
    ]);
});

test('DUTY STATUS TOGGLE & AUTO-ROUTING SKIPS AWAY EMPLOYEES', async () => {
    const suffix = `${Date.now()}b`;
    const owner = await User.create({
        name: 'Owner Duty',
        email: `owner.${suffix}@autobiz.test`,
        password: 'hashedpassword123',
        role: 'owner',
        status: 'active'
    });
    const salesA = await User.create({
        name: 'Sales Primary',
        email: `salesa.${suffix}@autobiz.test`,
        password: 'hashedpassword123',
        role: 'employee',
        status: 'active',
        dutyStatus: 'on_duty'
    });
    const salesB = await User.create({
        name: 'Sales Backup',
        email: `salesb.${suffix}@autobiz.test`,
        password: 'hashedpassword123',
        role: 'employee',
        status: 'active',
        dutyStatus: 'on_duty'
    });

    const orgSlug = `test-org-${Date.now()}`;
    const workspace = await Workspace.create({
        name: 'Duty Test Org',
        slug: orgSlug,
        ownerId: owner._id
    });

    await Membership.create([
        { workspaceId: workspace._id, userId: owner._id, role: 'owner', category: 'Operations', permissions: ['*'], membershipStatus: 'active' },
        { workspaceId: workspace._id, userId: salesA._id, role: 'employee', category: 'Sales', membershipStatus: 'active' },
        { workspaceId: workspace._id, userId: salesB._id, role: 'employee', category: 'Sales', membershipStatus: 'active' }
    ]);

    const salesAToken = makeToken(salesA);
    const salesBToken = makeToken(salesB);

    // Toggle salesA to away
    const toggleRes = await fetch(`${baseUrl}/users/duty-status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${salesAToken}` },
        body: JSON.stringify({ dutyStatus: 'away' })
    });
    assert.strictEqual(toggleRes.status, 200);
    const toggleJson = await toggleRes.json();
    assert.strictEqual(toggleJson.data.dutyStatus, 'away');

    // Public Sales enquiry should skip away salesA and route to salesB
    const enq1Res = await fetch(`${baseUrl}/enquiries/public/${orgSlug}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            customerName: 'Ramesh Lead',
            customerPhone: '919826099001',
            message: 'Need pricing quote for commercial AC purchase'
        })
    });
    assert.strictEqual(enq1Res.status, 201);
    const enq1Doc = await Enquiry.findById((await enq1Res.json()).data.enquiryId).lean();
    assert.strictEqual(String(enq1Doc.assignedTo), salesB._id.toString());

    // Mark salesB away too -> next enquiry stays unassigned instead of routing to away staff
    await fetch(`${baseUrl}/users/duty-status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${salesBToken}` },
        body: JSON.stringify({ dutyStatus: 'away' })
    });
    const enq2Res = await fetch(`${baseUrl}/enquiries/public/${orgSlug}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            customerName: 'Seema Lead',
            customerPhone: '919826099002',
            message: 'Share bulk pricing discount quote'
        })
    });
    assert.strictEqual(enq2Res.status, 201);
    const enq2Doc = await Enquiry.findById((await enq2Res.json()).data.enquiryId).lean();
    assert.strictEqual(enq2Doc.assignedTo, null);

    // Moving enq1 to in_progress -> delivered tracks on the enquiry directly WITHOUT creating a duplicate Task
    const inProgRes = await fetch(`${baseUrl}/enquiries/${enq1Doc._id}/status`, {
        method: 'PATCH',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${salesBToken}`,
            'X-Workspace-Id': workspace._id.toString()
        },
        body: JSON.stringify({ status: 'in_progress' })
    });
    assert.strictEqual(inProgRes.status, 200);
    const inProgJson = await inProgRes.json();
    assert.strictEqual(inProgJson.data.enquiry.status, 'in_progress');
    assert.strictEqual(inProgJson.data.enquiry.taskId, null);

    const deliveredRes = await fetch(`${baseUrl}/enquiries/${enq1Doc._id}/status`, {
        method: 'PATCH',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${salesBToken}`,
            'X-Workspace-Id': workspace._id.toString()
        },
        body: JSON.stringify({ status: 'delivered' })
    });
    assert.strictEqual(deliveredRes.status, 200);
    const deliveredJson = await deliveredRes.json();
    assert.strictEqual(deliveredJson.data.enquiry.status, 'delivered');
    assert.ok(deliveredJson.data.enquiry.resolvedAt);

    const dupTasksCount = await Task.countDocuments({ workspaceId: workspace._id });
    assert.strictEqual(dupTasksCount, 0);

    const countsRes = await fetch(`${baseUrl}/enquiries/counts`, {
        headers: { Authorization: `Bearer ${salesBToken}`, 'X-Workspace-Id': workspace._id.toString() }
    });
    assert.strictEqual(countsRes.status, 200);
    const countsJson = await countsRes.json();
    assert.strictEqual(countsJson.data.counts.resolved, 1);

    // Clean up
    await Promise.all([
        Enquiry.deleteMany({ workspaceId: workspace._id }),
        Task.deleteMany({ workspaceId: workspace._id }),
        Membership.deleteMany({ workspaceId: workspace._id }),
        Workspace.deleteOne({ _id: workspace._id }),
        User.deleteMany({ _id: { $in: [owner._id, salesA._id, salesB._id] } })
    ]);
});
