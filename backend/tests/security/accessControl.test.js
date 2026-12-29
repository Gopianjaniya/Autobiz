import test from 'node:test';
import assert from 'node:assert';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { env } from '../../src/config/env.js';
import { authenticate } from '../../src/middleware/authenticate.js';
import { requireWorkspace } from '../../src/middleware/requireWorkspace.js';
import { authorize } from '../../src/middleware/authorize.js';
import { PERMISSIONS, ROLES } from '../../src/security/permissions.js';
import { User } from '../../src/modules/users/user.model.js';
import { Workspace } from '../../src/modules/workspaces/workspace.model.js';
import { Membership } from '../../src/modules/workspaces/membership.model.js';
import { Workflow } from '../../src/modules/workflows/workflow.model.js';
import { workflowService } from '../../src/modules/workflows/workflow.service.js';
import { taskService } from '../../src/modules/tasks/task.service.js';
import { Task } from '../../src/modules/tasks/task.model.js';

const TEST_DB_URI = env.MONGODB_URI || 'mongodb://localhost:27017/flowmind';

test.before(async () => {
    if (mongoose.connection.readyState === 0) {
        await mongoose.connect(TEST_DB_URI);
    }
});

test.after(async () => {
    // Clean up ONLY test records created during this security suite
    const [secUsers, secWorkspaces] = await Promise.all([
        User.find({ email: /@test-sec\.com$/ }).select('_id').lean(),
        Workspace.find({ slug: /sec-test-/ }).select('_id').lean()
    ]);
    const secUserIds = secUsers.map((u) => u._id);
    const secWsIds = secWorkspaces.map((w) => w._id);

    if (secUserIds.length > 0 || secWsIds.length > 0) {
        await Membership.deleteMany({
            $or: [
                ...(secWsIds.length > 0 ? [{ workspaceId: { $in: secWsIds } }] : []),
                ...(secUserIds.length > 0 ? [{ userId: { $in: secUserIds } }] : [])
            ]
        });
    }
    await User.deleteMany({ email: /@test-sec\.com$/ });
    await Workspace.deleteMany({ slug: /sec-test-/ });
    await Workflow.deleteMany({ title: /Security Test WF/ });
    await Task.deleteMany({ title: /Security Test Task/ });
    await mongoose.disconnect();
});

test('SEC-01: authenticate middleware rejects request with missing token', async () => {
    const req = { headers: {} };
    let capturedError = null;
    const next = (err) => { capturedError = err; };

    await authenticate(req, {}, next);

    assert.ok(capturedError, 'Should return an error when token is missing');
    assert.strictEqual(capturedError.statusCode, 401);
});

test('SEC-01: authenticate middleware rejects forged or invalid token', async () => {
    const req = { headers: { authorization: 'Bearer invalid.jwt.token' } };
    let capturedError = null;
    const next = (err) => { capturedError = err; };

    await authenticate(req, {}, next);

    assert.ok(capturedError, 'Should reject invalid token');
    assert.strictEqual(capturedError.statusCode, 401);
});

test('SEC-01: authenticate middleware rejects token belonging to deleted user (Fail-Closed, no mock fallback)', async () => {
    const nonExistentUserId = new mongoose.Types.ObjectId();
    const token = jwt.sign(
        { id: nonExistentUserId, email: 'ghost@test-sec.com', role: 'owner' },
        env.JWT_SECRET,
        { expiresIn: '1h' }
    );

    const req = { headers: { authorization: `Bearer ${token}` } };
    let capturedError = null;
    let nextCalledWithoutError = false;
    const next = (err) => {
        if (err) capturedError = err;
        else nextCalledWithoutError = true;
    };

    await authenticate(req, {}, next);

    assert.strictEqual(nextCalledWithoutError, false, 'Must not authenticate non-existent user');
    assert.ok(capturedError, 'Should return an error');
    assert.strictEqual(capturedError.statusCode, 401);
    assert.strictEqual(req.user, undefined, 'Must not attach synthetic mock user or owner');
});

test('SEC-02: requireWorkspace rejects missing X-Workspace-Id header', async () => {
    const req = {
        headers: {},
        params: {},
        query: {},
        user: { _id: new mongoose.Types.ObjectId() }
    };
    let capturedError = null;
    const next = (err) => { capturedError = err; };

    await requireWorkspace(req, {}, next);

    assert.ok(capturedError, 'Should fail when workspace header is missing');
    assert.strictEqual(capturedError.statusCode, 400);
});

test('SEC-02: requireWorkspace rejects invalid ObjectId format', async () => {
    const req = {
        headers: { 'x-workspace-id': 'invalid-not-an-objectid' },
        params: {},
        query: {},
        user: { _id: new mongoose.Types.ObjectId() }
    };
    let capturedError = null;
    const next = (err) => { capturedError = err; };

    await requireWorkspace(req, {}, next);

    assert.ok(capturedError, 'Should fail on invalid ObjectId');
    assert.strictEqual(capturedError.statusCode, 400);
});

test('SEC-02: requireWorkspace rejects non-existent workspace', async () => {
    const nonExistentWorkspaceId = new mongoose.Types.ObjectId().toString();
    const req = {
        headers: { 'x-workspace-id': nonExistentWorkspaceId },
        params: {},
        query: {},
        user: { _id: new mongoose.Types.ObjectId() }
    };
    let capturedError = null;
    const next = (err) => { capturedError = err; };

    await requireWorkspace(req, {}, next);

    assert.ok(capturedError, 'Should fail when workspace does not exist');
    assert.strictEqual(capturedError.statusCode, 404);
});

test('SEC-02: requireWorkspace rejects user who is NOT a member of the workspace (403 Forbidden)', async () => {
    // Create User A and User B
    const userA = await User.create({
        name: 'User A',
        email: `usera_${Date.now()}@test-sec.com`,
        password: 'password123',
        role: 'editor'
    });

    const userB = await User.create({
        name: 'User B',
        email: `userb_${Date.now()}@test-sec.com`,
        password: 'password123',
        role: 'owner'
    });

    // Create Workspace B belonging to User B
    const workspaceB = await Workspace.create({
        name: 'Workspace B',
        slug: `sec-test-b-${Date.now()}`,
        ownerId: userB._id
    });

    await Membership.create({
        workspaceId: workspaceB._id,
        userId: userB._id,
        role: 'owner'
    });

    // User A attempts to access Workspace B
    const req = {
        headers: { 'x-workspace-id': workspaceB._id.toString() },
        params: {},
        query: {},
        user: userA
    };
    let capturedError = null;
    const next = (err) => { capturedError = err; };

    await requireWorkspace(req, {}, next);

    assert.ok(capturedError, 'User A must be rejected from Workspace B');
    assert.strictEqual(capturedError.statusCode, 403);
});

test('SEC-02: requireWorkspace accepts authorized member and attaches trusted context', async () => {
    const user = await User.create({
        name: 'Member User',
        email: `member_${Date.now()}@test-sec.com`,
        password: 'password123',
        role: 'viewer'
    });

    const workspace = await Workspace.create({
        name: 'Member Workspace',
        slug: `sec-test-mem-${Date.now()}`,
        ownerId: user._id
    });

    const membership = await Membership.create({
        workspaceId: workspace._id,
        userId: user._id,
        role: 'editor'
    });

    const req = {
        headers: { 'x-workspace-id': workspace._id.toString() },
        params: {},
        query: {},
        user
    };
    let capturedError = null;
    const next = (err) => { capturedError = err; };

    await requireWorkspace(req, {}, next);

    assert.strictEqual(capturedError, undefined, 'Should succeed without error');
    assert.strictEqual(req.workspaceId, workspace._id.toString());
    assert.strictEqual(req.workspaceRole, 'editor');
    assert.ok(req.workspace, 'Workspace model attached');
    assert.ok(req.membership, 'Membership model attached');
});

test('SEC-03: authorize middleware enforces workspace role permissions and rejects unauthorized actions', async () => {
    // Viewer role lacks WORKFLOW_DELETE permission
    const req = {
        user: { _id: new mongoose.Types.ObjectId() },
        workspaceRole: 'viewer'
    };
    let capturedError = null;
    const next = (err) => { capturedError = err; };

    const middleware = authorize(PERMISSIONS.WORKFLOW_DELETE);
    await middleware(req, {}, next);

    assert.ok(capturedError, 'Viewer must not be authorized to delete workflows');
    assert.strictEqual(capturedError.statusCode, 403);
});

test('SEC-03: authorize middleware permits owner with all permissions', async () => {
    const req = {
        user: { _id: new mongoose.Types.ObjectId() },
        workspaceRole: 'owner'
    };
    let capturedError = null;
    let nextCalled = false;
    const next = (err) => {
        if (err) capturedError = err;
        else nextCalled = true;
    };

    const middleware = authorize(PERMISSIONS.WORKFLOW_DELETE);
    await middleware(req, {}, next);

    assert.strictEqual(capturedError, null);
    assert.strictEqual(nextCalled, true, 'Owner should proceed');
});

test('SEC-04: Tenant Isolation - User cannot read, update, or delete Workflow of another workspace (IDOR protection)', async () => {
    const ownerA = await User.create({
        name: 'Tenant A',
        email: `tenant_a_${Date.now()}@test-sec.com`,
        password: 'password123'
    });
    const workspaceA = await Workspace.create({
        name: 'Workspace A',
        slug: `sec-test-a-${Date.now()}`,
        ownerId: ownerA._id
    });

    const ownerB = await User.create({
        name: 'Tenant B',
        email: `tenant_b_${Date.now()}@test-sec.com`,
        password: 'password123'
    });
    const workspaceB = await Workspace.create({
        name: 'Workspace B',
        slug: `sec-test-b2-${Date.now()}`,
        ownerId: ownerB._id
    });

    // Workflow created in Workspace B
    const workflowB = await workflowService.create(workspaceB._id, ownerB._id, {
        title: 'Security Test WF in Workspace B',
        description: 'Private workflow belonging to tenant B'
    });

    // Tenant A attempts to read Workflow B using Workspace A context
    await assert.rejects(
        async () => {
            await workflowService.getById(workflowB._id, workspaceA._id);
        },
        (err) => err.statusCode === 404,
        'Cross-tenant workflow read must return 404 Not Found'
    );

    // Tenant A attempts to update Workflow B using Workspace A context
    await assert.rejects(
        async () => {
            await workflowService.update(workflowB._id, workspaceA._id, {
                title: 'Hacked by Tenant A'
            });
        },
        (err) => err.statusCode === 404,
        'Cross-tenant workflow update must return 404 Not Found'
    );

    // Tenant A attempts to delete Workflow B using Workspace A context
    await assert.rejects(
        async () => {
            await workflowService.delete(workflowB._id, workspaceA._id);
        },
        (err) => err.statusCode === 404,
        'Cross-tenant workflow delete must return 404 Not Found'
    );

    // Verify Workflow B was untouched
    const verifiedB = await workflowService.getById(workflowB._id, workspaceB._id);
    assert.strictEqual(verifiedB.title, 'Security Test WF in Workspace B');
});

test('SEC-04: Workflow update rejects modification of immutable fields (_id, workspaceId, createdBy)', async () => {
    const owner = await User.create({
        name: 'Immutability Owner',
        email: `immutable_${Date.now()}@test-sec.com`,
        password: 'password123'
    });
    const workspace = await Workspace.create({
        name: 'Immutability Workspace',
        slug: `sec-test-imm-${Date.now()}`,
        ownerId: owner._id
    });

    const originalWorkflow = await workflowService.create(workspace._id, owner._id, {
        title: 'Security Test WF Original',
        description: 'Testing immutable protection'
    });

    const foreignWorkspaceId = new mongoose.Types.ObjectId();
    const foreignUserId = new mongoose.Types.ObjectId();

    // Attempt to hijack ownership and workspaceId
    const updated = await workflowService.update(originalWorkflow._id, workspace._id, {
        title: 'Updated Title',
        workspaceId: foreignWorkspaceId,
        createdBy: foreignUserId
    });

    assert.strictEqual(updated.title, 'Updated Title');
    assert.strictEqual(updated.workspaceId.toString(), workspace._id.toString(), 'workspaceId must not change');
    assert.strictEqual(updated.createdBy.toString(), owner._id.toString(), 'createdBy must not change');
});

test('SEC-04: Tenant Isolation - Task service enforces workspace scoping on update and delete', async () => {
    const ws1 = new mongoose.Types.ObjectId();
    const ws2 = new mongoose.Types.ObjectId();

    const task = await Task.create({
        workspaceId: ws1,
        title: 'Security Test Task WS1',
        status: 'todo'
    });

    // Updating task from ws2 context must throw 404
    await assert.rejects(
        async () => {
            await taskService.update(task._id, ws2, { status: 'done' });
        },
        (err) => err.statusCode === 404,
        'Cross-tenant task update must return 404'
    );

    // Deleting task from ws2 context must throw 404
    await assert.rejects(
        async () => {
            await taskService.delete(task._id, ws2);
        },
        (err) => err.statusCode === 404,
        'Cross-tenant task delete must return 404'
    );

    // Task must still exist in ws1
    const taskInWs1 = await Task.findOne({ _id: task._id, workspaceId: ws1 });
    assert.ok(taskInWs1, 'Task in WS1 should not have been affected');
    assert.strictEqual(taskInWs1.status, 'todo');
});

test('SEC-01 & REL-02: DB lookup error fails closed with 503 and never synthesizes mock owner', async () => {
    // Mock User.findById to simulate a database outage / connection loss
    const originalFindById = User.findById;
    User.findById = () => ({
        select: () => Promise.reject(new Error('MongoNetworkTimeoutError: connection timed out'))
    });

    try {
        const token = jwt.sign(
            { id: new mongoose.Types.ObjectId(), email: 'victim@test-sec.com' },
            env.JWT_SECRET,
            { expiresIn: '1h' }
        );

        const req = { headers: { authorization: `Bearer ${token}` } };
        let capturedError = null;
        const next = (err) => { capturedError = err; };

        await authenticate(req, {}, next);

        assert.ok(capturedError, 'DB outage must produce an error');
        assert.strictEqual(capturedError.statusCode, 503, 'Must fail closed with 503 Service Unavailable');
        assert.strictEqual(req.user, undefined, 'Must never synthesize mock user on DB error');
    } finally {
        User.findById = originalFindById;
    }
});
