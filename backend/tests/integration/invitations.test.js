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
    const updatedInvite = await Invitation.findOne({ tokenHash: hashInvitationToken(invite.token) });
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
// ---------------------------------------------------------------------------
// SECURITY: invitation token injection & raw token storage
// ---------------------------------------------------------------------------
test('SECURITY: operator object token is rejected (validate / accept / acceptAndRegister)', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const workspace = await Workspace.create({
        name: 'Injection Guard Store',
        slug: `inject-guard-${Date.now()}`,
        ownerId
    });
    const invite = await invitationService.createInvitation({
        workspaceId: workspace._id.toString(),
        email: `victim.${Date.now()}@test.com`,
        name: 'Victim',
        category: 'Sales',
        role: 'sales',
        invitedBy: ownerId
    });

    const operators = [
        { $ne: null },
        { $gt: '' },
        { $regex: '.*' },
        { $exists: true },
        ['not-a-string'],
        12345,
        { tokenHash: { $ne: null } }
    ];

    for (const badToken of operators) {
        await assert.rejects(
            () => invitationService.validateInvitation(badToken),
            (err) => err.statusCode === 400 || err.statusCode === 404,
            `validateInvitation must reject ${JSON.stringify(badToken)}`
        );
        await assert.rejects(
            () => invitationService.acceptInvitation(badToken, new mongoose.Types.ObjectId().toString()),
            (err) => err.statusCode === 400 || err.statusCode === 404,
            `acceptInvitation must reject ${JSON.stringify(badToken)}`
        );
        await assert.rejects(
            () => invitationService.acceptAndRegister({ rawToken: badToken, name: 'Attacker', password: 'password123' }),
            (err) => err.statusCode === 400 || err.statusCode === 404,
            `acceptAndRegister must reject ${JSON.stringify(badToken)}`
        );
    }

    // Invitation must still be pending and NOT accepted by any of the above attempts
    const stillPending = await Invitation.findById(invite._id);
    assert.strictEqual(stillPending.status, 'pending');

    // Raw token must not be stored on the document
    const raw = await mongoose.connection.collection('invitations').findOne({ _id: invite._id });
    assert.strictEqual(raw.token, undefined, 'raw token must never be stored in DB');
    assert.ok(raw.tokenHash, 'tokenHash must be stored');
});

test('SECURITY: legacy raw-token filter cannot resolve (tokenHash-only lookup)', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const workspace = await Workspace.create({
        name: 'Legacy Lookup Store',
        slug: `legacy-lookup-${Date.now()}`,
        ownerId
    });
    const invite = await invitationService.createInvitation({
        workspaceId: workspace._id.toString(),
        email: `legacy.${Date.now()}@test.com`,
        name: 'Legacy',
        category: 'Sales',
        role: 'sales',
        invitedBy: ownerId
    });

    // Querying by raw token field finds nothing because lookup is hash-only
    const byRaw = await Invitation.findOne({ token: invite.token });
    assert.strictEqual(byRaw, null);
});test('SECURITY: non-owner cannot invite role owner/admin or grant more permissions than they have', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const managerId = new mongoose.Types.ObjectId();
    const workspace = await Workspace.create({
        name: 'Role Guard Store',
        slug: `role-guard-${Date.now()}`,
        ownerId
    });

    // Manager has WORKSPACE_INVITE but only a limited permission set
    const managerPermissions = ['workspace:invite', 'enquiries:view', 'tasks:view'];
    await Membership.create({
        workspaceId: workspace._id,
        userId: managerId,
        role: 'manager',
        category: 'Sales',
        permissions: managerPermissions,
        membershipStatus: 'active'
    });

    // Manager trying to invite an owner -> 403
    await assert.rejects(
        () => invitationService.createInvitation({
            workspaceId: workspace._id.toString(),
            email: `owner.${Date.now()}@test.com`,
            role: 'owner',
            category: 'Operations',
            invitedBy: managerId,
            actorRole: 'manager',
            actorPermissions: managerPermissions
        }),
        (err) => err.statusCode === 403 || err.statusCode === 400
    );

    // Admin trying to invite owner -> 403
    await assert.rejects(
        () => invitationService.createInvitation({
            workspaceId: workspace._id.toString(),
            email: `owner2.${Date.now()}@test.com`,
            role: 'owner',
            category: 'Operations',
            invitedBy: managerId,
            actorRole: 'admin',
            actorPermissions: ['*']
        }),
        (err) => err.statusCode === 403 || err.statusCode === 400
    );

    // Manager trying to grant a permission they do not hold -> 403
    await assert.rejects(
        () => invitationService.createInvitation({
            workspaceId: workspace._id.toString(),
            email: `escalate.${Date.now()}@test.com`,
            role: 'sales',
            category: 'Sales',
            permissions: ['enquiries:view', 'workspace:update'],
            invitedBy: managerId,
            actorRole: 'manager',
            actorPermissions: managerPermissions
        }),
        (err) => err.statusCode === 403
    );

    // Manager inviting with allowed role + subset of own permissions succeeds
    const okInvite = await invitationService.createInvitation({
        workspaceId: workspace._id.toString(),
        email: `okstaff.${Date.now()}@test.com`,
        role: 'sales',
        category: 'Sales',
        permissions: ['enquiries:view'],
        invitedBy: managerId,
        actorRole: 'manager',
        actorPermissions: managerPermissions
    });
    assert.strictEqual(okInvite.role, 'sales');
    assert.deepStrictEqual(okInvite.permissions, ['enquiries:view']);

    // Owner can invite any allowed role (including owner-created owner/admin)
    const ownerInvite = await invitationService.createInvitation({
        workspaceId: workspace._id.toString(),
        email: `admin.${Date.now()}@test.com`,
        role: 'admin',
        category: 'Operations',
        invitedBy: ownerId,
        actorRole: 'owner',
        actorPermissions: ['*']
    });
    assert.strictEqual(ownerInvite.role, 'admin');

    // Unknown/arbitrary role rejected
    await assert.rejects(
        () => invitationService.createInvitation({
            workspaceId: workspace._id.toString(),
            email: `weird.${Date.now()}@test.com`,
            role: 'superuser',
            category: 'Operations',
            invitedBy: ownerId,
            actorRole: 'owner',
            actorPermissions: ['*']
        }),
        (err) => err.statusCode === 400
    );
});