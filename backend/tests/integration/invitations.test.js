import test from 'node:test';
import assert from 'node:assert';
import mongoose from 'mongoose';
import { env } from '../../src/config/env.js';
import { invitationService } from '../../src/modules/invitations/invitation.service.js';
import { Invitation, hashInvitationToken } from '../../src/modules/invitations/invitation.model.js';
import { Workspace } from '../../src/modules/workspaces/workspace.model.js';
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

test('INVITATIONS: Validate and accept invitation creates membership and returns workspace with role', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const employeeId = new mongoose.Types.ObjectId();

    const workspace = await Workspace.create({
        name: 'TechFlow Systems',
        slug: `techflow-${Date.now()}`,
        ownerId
    });

    const invite = await invitationService.createInvitation({
        workspaceId: workspace._id.toString(),
        email: `emp.sales.${Date.now()}@test.com`,
        name: 'Sales Specialist',
        role: 'sales',
        category: 'Sales',
        department: 'Sales',
        invitedBy: ownerId
    });

    assert.ok(invite.token);
    assert.strictEqual(invite.status, 'pending');

    // 1. Validate invitation token
    const validated = await invitationService.validateInvitation(invite.token);
    assert.strictEqual(validated.valid, true);
    assert.strictEqual(validated.role, 'sales');

    // 2. Accept invitation
    const accepted = await invitationService.acceptInvitation(invite.token, employeeId.toString());
    assert.strictEqual(accepted.role, 'sales');
    assert.strictEqual(accepted.workspace.name, 'TechFlow Systems');

    // 3. Verify membership exists in database with 'sales' role
    const membership = await Membership.findOne({
        workspaceId: workspace._id,
        userId: employeeId
    });
    assert.ok(membership);
    assert.strictEqual(membership.role, 'sales');

    // 4. Verify invitation is now marked accepted
    const updatedInvite = await Invitation.findOne({ token: invite.token });
    assert.strictEqual(updatedInvite.status, 'accepted');
});

test('INVITATIONS: Full lifecycle (create, hash, resend, copy link, revoke)', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const workspace = await Workspace.create({
        name: 'Apex Innovations',
        slug: `apex-${Date.now()}`,
        ownerId
    });

    const email = `sales.agent.${Date.now()}@apex.com`;
    const invite = await invitationService.createInvitation({
        workspaceId: workspace._id.toString(),
        email,
        name: 'Agent Smith',
        category: 'Sales',
        role: 'sales',
        permissions: ['enquiries:view', 'enquiries:update_status'],
        invitedBy: ownerId
    });

    assert.ok(invite.token);
    assert.ok(invite.invitationLink.includes('/employee/join?token='));
    assert.strictEqual(invite.status, 'pending');
    assert.strictEqual(invite.category, 'Sales');

    // Verify tokenHash is stored in DB
    const dbRecord = await Invitation.findById(invite._id);
    assert.ok(dbRecord.tokenHash);
    assert.strictEqual(dbRecord.tokenHash, hashInvitationToken(invite.token));

    // Validate token
    const validated = await invitationService.validateInvitation(invite.token);
    assert.strictEqual(validated.valid, true);
    assert.strictEqual(validated.category, 'Sales');

    // Resend invitation (regenerates token and extends expiry)
    const resent = await invitationService.resendInvitation({
        workspaceId: workspace._id.toString(),
        invitationId: invite._id.toString(),
        requestedBy: ownerId
    });
    assert.ok(resent.token);
    assert.notStrictEqual(resent.token, invite.token);

    // Old token must fail
    await assert.rejects(
        async () => await invitationService.validateInvitation(invite.token)
    );

    // New token must validate
    const validatedNew = await invitationService.validateInvitation(resent.token);
    assert.strictEqual(validatedNew.valid, true);

    // Revoke invitation
    await invitationService.revokeInvitation({
        workspaceId: workspace._id.toString(),
        invitationId: invite._id.toString()
    });

    // Revoked token must reject with 410
    await assert.rejects(
        async () => await invitationService.validateInvitation(resent.token),
        (err) => err.statusCode === 410
    );
});

test('INVITATIONS: Accept and register new employee atomically', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const workspace = await Workspace.create({
        name: 'Prime Retailers',
        slug: `prime-${Date.now()}`,
        ownerId
    });

    const email = `priya.${Date.now()}@primeretail.com`;
    const invite = await invitationService.createInvitation({
        workspaceId: workspace._id.toString(),
        email,
        name: 'Priya Verma',
        category: 'Support',
        role: 'support',
        permissions: ['enquiries:view', 'enquiries:update_status', 'tasks:manage'],
        invitedBy: ownerId
    });

    // Accept and register
    const regResult = await invitationService.acceptAndRegister({
        rawToken: invite.token,
        name: 'Priya Verma',
        password: 'password123'
    });

    assert.ok(regResult.token);
    assert.strictEqual(regResult.user.email, email);
    assert.strictEqual(regResult.user.role, 'member');
    assert.strictEqual(regResult.workspace.role, 'support');
    assert.strictEqual(regResult.workspace.category, 'Support');

    // Verify membership in DB
    const membership = await Membership.findOne({
        workspaceId: workspace._id,
        userId: regResult.user.id
    });
    assert.ok(membership);
    assert.strictEqual(membership.role, 'support');
    assert.strictEqual(membership.category, 'Support');
    assert.ok(membership.permissions.includes('enquiries:update_status'));

    // Verify invitation status is accepted
    const updatedInvite = await Invitation.findById(invite._id);
    assert.strictEqual(updatedInvite.status, 'accepted');
});
