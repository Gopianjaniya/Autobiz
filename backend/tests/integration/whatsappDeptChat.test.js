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
import { Product } from '../../src/modules/products/product.model.js';
import { Enquiry } from '../../src/modules/enquiries/enquiry.model.js';
import { Notification } from '../../src/modules/notifications/notification.model.js';
import { ChatMessage } from '../../src/modules/whatsapp/chatMessage.model.js';

const TEST_DB_URI = env.MONGODB_URI || 'mongodb://localhost:27017/flowmind';
let server;
let baseUrl;
let workspace;
let owner;
let sales1;
let sales2;
let delivery1;
let support1;
let tokens;
let salesEnquiryId;
let deliveryEnquiryId;
let supportEnquiryId;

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
    baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

    const suffix = Date.now();
    owner = await User.create({
        name: 'Shop Owner',
        email: `wa.owner.${suffix}@wachat.test`,
        password: 'hashedpassword123',
        role: 'owner',
        status: 'active'
    });
    sales1 = await User.create({
        name: 'Rohan Sales',
        email: `wa.sales1.${suffix}@wachat.test`,
        password: 'hashedpassword123',
        role: 'employee',
        status: 'active',
        dutyStatus: 'on_duty'
    });
    sales2 = await User.create({
        name: 'Ananya Sales',
        email: `wa.sales2.${suffix}@wachat.test`,
        password: 'hashedpassword123',
        role: 'employee',
        status: 'active',
        dutyStatus: 'on_duty'
    });
    delivery1 = await User.create({
        name: 'Priya Delivery',
        email: `wa.delivery.${suffix}@wachat.test`,
        password: 'hashedpassword123',
        role: 'employee',
        status: 'active',
        dutyStatus: 'on_duty'
    });
    support1 = await User.create({
        name: 'Vijay Support',
        email: `wa.support.${suffix}@wachat.test`,
        password: 'hashedpassword123',
        role: 'employee',
        status: 'active',
        dutyStatus: 'on_duty'
    });

    workspace = await Workspace.create({
        name: 'AutoBiz Electronics',
        slug: `wa-org-${suffix}`,
        ownerId: owner._id,
        // Inbound WhatsApp messages are attributed to the workspace that owns the
        // receiving business phone_number_id — this test posts as `shop_phone_1`.
        storeSettings: { whatsappPhoneNumberId: 'shop_phone_1' }
    });

    await Membership.create([
        { workspaceId: workspace._id, userId: owner._id, role: 'owner', category: 'Operations', permissions: ['*'], membershipStatus: 'active' },
        { workspaceId: workspace._id, userId: sales1._id, role: 'employee', category: 'Sales', membershipStatus: 'active' },
        { workspaceId: workspace._id, userId: sales2._id, role: 'employee', category: 'Sales', membershipStatus: 'active' },
        { workspaceId: workspace._id, userId: delivery1._id, role: 'employee', category: 'Delivery', membershipStatus: 'active' },
        { workspaceId: workspace._id, userId: support1._id, role: 'employee', category: 'Support', membershipStatus: 'active' }
    ]);

    tokens = {
        owner: makeToken(owner),
        sales1: makeToken(sales1),
        sales2: makeToken(sales2),
        delivery1: makeToken(delivery1),
        support1: makeToken(support1)
    };
});

test.after(async () => {
    if (mongoose.connection.readyState === 1 && workspace) {
        await Promise.all([
            ChatMessage.deleteMany({ workspaceId: workspace._id }),
            Notification.deleteMany({ workspaceId: workspace._id }),
            Enquiry.deleteMany({ workspaceId: workspace._id }),
            Product.deleteMany({ workspaceId: workspace._id }),
            Membership.deleteMany({ workspaceId: workspace._id }),
            Workspace.deleteMany({ _id: workspace._id }),
            User.deleteMany({ _id: { $in: [owner._id, sales1._id, sales2._id, delivery1._id, support1._id] } })
        ]);
    }
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
    }
});

test('Storefront enquiry routes to least-loaded On-Duty Sales staff and saves department', async () => {
    const prod = await Product.create({
        workspaceId: workspace._id,
        name: 'Samsung 43 4K TV',
        price: 34990,
        category: 'Electronics'
    });

    // Give sales1 an existing open enquiry so sales2 (0 open) is least-loaded
    await Enquiry.create({
        workspaceId: workspace._id,
        name: 'Existing Sales Lead',
        email: 'existing@autobiz.test',
        phone: '+919900001111',
        message: 'Need price for refrigerator',
        category: 'Sales',
        department: 'Sales',
        status: 'new',
        assignedTo: sales1._id
    });

    const pubRes = await fetch(`${baseUrl}/enquiries/public/${workspace.slug}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            customerName: 'Aarav Patel',
            customerPhone: '9811112222',
            productId: prod._id.toString(),
            message: 'Please share best price & EMI quote for Samsung TV'
        })
    });
    assert.strictEqual(pubRes.status, 201);
    const pubJson = await pubRes.json();
    assert.strictEqual(pubJson.data.customerPhone, '919811112222');
    salesEnquiryId = pubJson.data.enquiryId;

    const saved = await Enquiry.findById(salesEnquiryId).lean();
    assert.strictEqual(saved.department, 'Sales');
    assert.strictEqual(String(saved.assignedTo), sales2._id.toString(), 'Least-loaded Sales staff (sales2) should be assigned');
});

test('Incoming WhatsApp webhook notifies ONLY assigned Sales staff + Owner (hidden from Delivery & Support)', async () => {
    const origVerify = process.env.WHATSAPP_VERIFY_TOKEN;
    const origNum = process.env.WHATSAPP_PHONE_NUMBER_ID;
    process.env.WHATSAPP_VERIFY_TOKEN = 'wa-verify-secret-123';
    // The tenant is resolved from the configured business number id on the server.
    process.env.WHATSAPP_PHONE_NUMBER_ID = 'shop_phone_1';

    try {
        const badVerify = await fetch(`${baseUrl}/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=xyz`);
        assert.strictEqual(badVerify.status, 403);

        const okVerify = await fetch(`${baseUrl}/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wa-verify-secret-123&hub.challenge=wa_chal_77`);
        assert.strictEqual(okVerify.status, 200);
        assert.strictEqual(await okVerify.text(), 'wa_chal_77');

        // Clear prior notifications so we check strictly who receives this incoming WhatsApp alert
        await Notification.deleteMany({ workspaceId: workspace._id });

        const hookRes = await fetch(`${baseUrl}/webhooks/whatsapp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                object: 'whatsapp_business_account',
                entry: [
                    {
                        id: 'waba_1',
                        changes: [
                            {
                                field: 'messages',
                                value: {
                                    messaging_product: 'whatsapp',
                                    metadata: { phone_number_id: 'shop_phone_1' },
                                    contacts: [{ profile: { name: 'Aarav Patel' }, wa_id: '919811112222' }],
                                    messages: [
                                        {
                                            from: '919811112222',
                                            id: 'wamid.incoming.sales.1',
                                            timestamp: String(Math.floor(Date.now() / 1000)),
                                            type: 'text',
                                            text: { body: 'Yes, can you share 12-month EMI breakup?' }
                                        }
                                    ]
                                }
                            }
                        ]
                    }
                ]
            })
        });
        assert.strictEqual(hookRes.status, 200);
        const hookJson = await hookRes.json();
        assert.strictEqual(hookJson.data.processedMessages, 1);

        // Verify strict Notification recipients: ONLY sales2 + owner
        const notifs = await Notification.find({ workspaceId: workspace._id }).lean();
        const notifiedIds = notifs.map((n) => String(n.userId));
        assert.ok(notifiedIds.includes(sales2._id.toString()), 'Assigned Sales staff must receive notification');
        assert.ok(notifiedIds.includes(owner._id.toString()), 'Owner must receive notification');
        assert.ok(!notifiedIds.includes(delivery1._id.toString()), 'Delivery staff must NOT receive Sales notification');
        assert.ok(!notifiedIds.includes(support1._id.toString()), 'Support staff must NOT receive Sales notification');
        assert.ok(!notifiedIds.includes(sales1._id.toString()), 'Unassigned Sales colleague must NOT receive notification');

        // Verify inbox visibility: sales2 sees Aarav's thread, delivery1 & support1 see 0 threads
        const sales2Inbox = await fetch(`${baseUrl}/whatsapp/threads`, {
            headers: { Authorization: `Bearer ${tokens.sales2}`, 'X-Workspace-Id': workspace._id.toString() }
        });
        assert.strictEqual(sales2Inbox.status, 200);
        const sales2Json = await sales2Inbox.json();
        assert.strictEqual(sales2Json.data.threads.length, 1);
        assert.strictEqual(sales2Json.data.threads[0].department, 'Sales');

        const delInbox = await fetch(`${baseUrl}/whatsapp/threads`, {
            headers: { Authorization: `Bearer ${tokens.delivery1}`, 'X-Workspace-Id': workspace._id.toString() }
        });
        const delJson = await delInbox.json();
        assert.strictEqual(delJson.data.threads.length, 0);

        const supInbox = await fetch(`${baseUrl}/whatsapp/threads`, {
            headers: { Authorization: `Bearer ${tokens.support1}`, 'X-Workspace-Id': workspace._id.toString() }
        });
        const supJson = await supInbox.json();
        assert.strictEqual(supJson.data.threads.length, 0);
    } finally {
        if (origVerify === undefined) delete process.env.WHATSAPP_VERIFY_TOKEN;
        else process.env.WHATSAPP_VERIFY_TOKEN = origVerify;
        if (origNum === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
        else process.env.WHATSAPP_PHONE_NUMBER_ID = origNum;
    }
});

test('Delivery & Support staff receive 403 Forbidden accessing Sales chat; assigned Sales staff reply transitions status to in_progress', async () => {
    // Delivery & Support blocked from GET & POST on Sales enquiry chat
    for (const badToken of [tokens.delivery1, tokens.support1, tokens.sales1]) {
        const getForbidden = await fetch(`${baseUrl}/enquiries/${salesEnquiryId}/messages`, {
            headers: { Authorization: `Bearer ${badToken}`, 'X-Workspace-Id': workspace._id.toString() }
        });
        assert.strictEqual(getForbidden.status, 403);

        const postForbidden = await fetch(`${baseUrl}/enquiries/${salesEnquiryId}/messages`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${badToken}`,
                'X-Workspace-Id': workspace._id.toString()
            },
            body: JSON.stringify({ text: 'Unauthorized message' })
        });
        assert.strictEqual(postForbidden.status, 403);
    }

    // Assigned Sales staff (sales2) fetches and replies (uses dev simulator when WHATSAPP_TOKEN unset)
    const getOk = await fetch(`${baseUrl}/enquiries/${salesEnquiryId}/messages`, {
        headers: { Authorization: `Bearer ${tokens.sales2}`, 'X-Workspace-Id': workspace._id.toString() }
    });
    assert.strictEqual(getOk.status, 200);
    const getBody = await getOk.json();
    assert.strictEqual(getBody.data.customerPhone, '919811112222');
    assert.strictEqual(getBody.data.messages.length, 1);

    const postOk = await fetch(`${baseUrl}/enquiries/${salesEnquiryId}/messages`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${tokens.sales2}`,
            'X-Workspace-Id': workspace._id.toString()
        },
        body: JSON.stringify({ text: 'Hi Aarav, EMI starts at Rs 2,999/month with zero down payment!' })
    });
    assert.strictEqual(postOk.status, 201);
    const postBody = await postOk.json();
    assert.strictEqual(postBody.data.message.senderStaffName, 'Ananya Sales');
    assert.strictEqual(postBody.data.enquiry.status, 'in_progress', 'First reply must move enquiry to in_progress');
});

test('Owner / Admin can fetch, filter, and reply across Sales, Delivery & Support departments', async () => {
    const delEnq = await Enquiry.create({
        workspaceId: workspace._id,
        name: 'Sunita Delivery',
        email: 'sunita@autobiz.test',
        phone: '+919425077889',
        message: 'When will my AC be delivered?',
        category: 'Delivery',
        department: 'Delivery',
        status: 'new',
        assignedTo: delivery1._id
    });
    deliveryEnquiryId = delEnq._id.toString();

    const supEnq = await Enquiry.create({
        workspaceId: workspace._id,
        name: 'Rajesh Support',
        email: 'rajesh@autobiz.test',
        phone: '+919009055667',
        message: 'Remote sensor not responding, need service.',
        category: 'Support',
        department: 'Support',
        status: 'new',
        assignedTo: support1._id
    });
    supportEnquiryId = supEnq._id.toString();

    // Owner sees all 3 departments (plus Existing Sales Lead = 4 total)
    const allRes = await fetch(`${baseUrl}/whatsapp/threads`, {
        headers: { Authorization: `Bearer ${tokens.owner}`, 'X-Workspace-Id': workspace._id.toString() }
    });
    assert.strictEqual(allRes.status, 200);
    const allJson = await allRes.json();
    assert.ok(allJson.data.departmentCounts.Sales >= 1);
    assert.strictEqual(allJson.data.departmentCounts.Delivery, 1);
    assert.strictEqual(allJson.data.departmentCounts.Support, 1);

    // Owner filters strictly by Delivery
    const delRes = await fetch(`${baseUrl}/whatsapp/threads?department=Delivery`, {
        headers: { Authorization: `Bearer ${tokens.owner}`, 'X-Workspace-Id': workspace._id.toString() }
    });
    const delJson = await delRes.json();
    assert.strictEqual(delJson.data.threads.length, 1);
    assert.strictEqual(delJson.data.threads[0].department, 'Delivery');

    // Owner filters strictly by Support
    const supRes = await fetch(`${baseUrl}/whatsapp/threads?department=Support`, {
        headers: { Authorization: `Bearer ${tokens.owner}`, 'X-Workspace-Id': workspace._id.toString() }
    });
    const supJson = await supRes.json();
    assert.strictEqual(supJson.data.threads.length, 1);
    assert.strictEqual(supJson.data.threads[0].department, 'Support');

    // Owner can reply directly in Delivery or Support threads with staff attribution
    const ownerReply = await fetch(`${baseUrl}/enquiries/${supportEnquiryId}/messages`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${tokens.owner}`,
            'X-Workspace-Id': workspace._id.toString()
        },
        body: JSON.stringify({ text: 'Hello Rajesh, our technician Vijay will visit at 11 AM.' })
    });
    assert.strictEqual(ownerReply.status, 201);
    const ownerReplyJson = await ownerReply.json();
    assert.strictEqual(ownerReplyJson.data.message.senderStaffName, 'Shop Owner');
    assert.strictEqual(ownerReplyJson.data.message.department, 'Support');

    // Delivery staff sees ONLY Delivery thread (not Support or Sales)
    const delStaffInbox = await fetch(`${baseUrl}/whatsapp/threads`, {
        headers: { Authorization: `Bearer ${tokens.delivery1}`, 'X-Workspace-Id': workspace._id.toString() }
    });
    const delStaffJson = await delStaffInbox.json();
    assert.strictEqual(delStaffJson.data.threads.length, 1);
    assert.strictEqual(String(delStaffJson.data.threads[0].enquiryId), deliveryEnquiryId);
});
