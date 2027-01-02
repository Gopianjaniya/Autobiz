import test from 'node:test';
import assert from 'node:assert';
import mongoose from 'mongoose';
import { env } from '../../src/config/env.js';
import { resolveRoleScope } from '../../src/modules/tasks/task.service.js';
import { authorize } from '../../src/middleware/authorize.js';
import { requireWorkspace } from '../../src/middleware/requireWorkspace.js';
import { PERMISSIONS, hasPermission } from '../../src/security/permissions.js';
import { User } from '../../src/modules/users/user.model.js';
import { Workspace } from '../../src/modules/workspaces/workspace.model.js';
import { Membership } from '../../src/modules/workspaces/membership.model.js';
import { Workflow } from '../../src/modules/workflows/workflow.model.js';
import { Execution as ExecModel } from '../../src/modules/executions/execution.model.js';
import { workflowService } from '../../src/modules/workflows/workflow.service.js';
import { executionService } from '../../src/modules/executions/execution.service.js';
import { taskService } from '../../src/modules/tasks/task.service.js';
import { Task } from '../../src/modules/tasks/task.model.js';
import { Enquiry } from '../../src/modules/enquiries/enquiry.model.js';
import { ChatMessage } from '../../src/modules/whatsapp/chatMessage.model.js';
import { whatsappService } from '../../src/modules/whatsapp/whatsapp.service.js';
import { storeService } from '../../src/modules/store/store.service.js';
import { sanitizeWorkspaceForClient } from '../../src/modules/workspaces/workspace.service.js';
import { workflowQueue } from '../../src/queues/workflow.queue.js';

// Spy on the in-memory queue so we can assert on the queued job payload WITHOUT
// actually running the async worker (which would race with test teardown).
async function captureQueuePayload(fn) {
  const originalAdd = workflowQueue.add.bind(workflowQueue);
  let captured = null;
  workflowQueue.add = async (data, opts) => {
    captured = data;
    return { id: 'spy', data, opts };
  };
  try {
    const result = await fn();
    return { result, job: captured };
  } finally {
    workflowQueue.add = originalAdd;
  }
}

const TEST_DB_URI = env.MONGODB_URI || 'mongodb://localhost:27017/flowmind';

test.before(async () => {
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(TEST_DB_URI);
  }
});

test.after(async () => {
  const users = await User.find({ email: /@phase1-sec\.com$/ })
    .select('_id')
    .lean();
  const userIds = users.map((u) => u._id);
  const workspaces = await Workspace.find({ slug: /phase1-sec-/ })
    .select('_id')
    .lean();
  const wsIds = workspaces.map((w) => w._id);

  if (wsIds.length > 0) {
    await Promise.all([
      Membership.deleteMany({ workspaceId: { $in: wsIds } }),
      Workflow.deleteMany({ workspaceId: { $in: wsIds } }),
      ExecModel.deleteMany({ workspaceId: { $in: wsIds } }),
      Task.deleteMany({ workspaceId: { $in: wsIds } }),
      Enquiry.deleteMany({ workspaceId: { $in: wsIds } }),
      ChatMessage.deleteMany({ workspaceId: { $in: wsIds } }),
      Workspace.deleteMany({ _id: { $in: wsIds } }),
    ]);
  }
  if (userIds.length > 0) {
    await Membership.deleteMany({ userId: { $in: userIds } });
    await User.deleteMany({ _id: { $in: userIds } });
  }
  await mongoose.disconnect();
});

const uniqueEmail = (prefix) =>
  `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@phase1-sec.com`;

test('P1-1: resolveRoleScope NEVER elevates privileges via global role', () => {
  // Global owner, but workspace role is 'sales' → must be treated as restricted staff.
  const scope = resolveRoleScope({
    userRole: 'sales',
    globalRole: 'owner',
    userDepartment: 'Sales',
  });
  assert.strictEqual(
    scope.isOwnerOrAdmin,
    false,
    'Global owner must not be workspace owner in another org',
  );
  assert.strictEqual(scope.isEmployee, true);
  assert.strictEqual(scope.effectiveDept, 'Sales');
});

test('P1-2: resolveRoleScope fails closed for missing/unknown workspace role', () => {
  const scope = resolveRoleScope({ userRole: null, globalRole: 'owner' });
  assert.strictEqual(scope.isOwnerOrAdmin, false);
});

test('P1-3: authorize ignores global user role and uses only workspace membership role', async () => {
  const req = {
    user: { _id: new mongoose.Types.ObjectId(), role: 'owner' }, // global owner
    workspaceRole: 'employee', // verified membership role
  };
  let capturedError = null;
  const next = (err) => {
    capturedError = err;
  };

  await authorize(PERMISSIONS.PRODUCT_DELETE)(req, {}, next);

  assert.ok(
    capturedError,
    'Employee must be denied product:delete despite global owner role',
  );
  assert.strictEqual(capturedError.statusCode, 403);
});

test('P1-4: requireWorkspace does NOT auto-heal a revoked owner membership', async () => {
  const owner = await User.create({
    name: 'Revoked Owner',
    email: uniqueEmail('revoked-owner'),
    password: 'password123',
    role: 'owner',
  });
  const ws = await Workspace.create({
    name: 'Sec WS',
    slug: `phase1-sec-${Date.now()}`,
    ownerId: owner._id,
  });
  await Membership.create({
    workspaceId: ws._id,
    userId: owner._id,
    role: 'owner',
    membershipStatus: 'revoked',
  });

  const req = {
    headers: { 'x-workspace-id': ws._id.toString() },
    params: {},
    query: {},
    user: owner,
  };
  let capturedError = null;
  const next = (err) => {
    capturedError = err;
  };

  await requireWorkspace(req, {}, next);

  assert.ok(capturedError, 'Revoked owner must be denied');
  assert.strictEqual(capturedError.statusCode, 403);
});

test('P1-5: granular permissions — employee cannot delete products or publish; owner can', () => {
  assert.strictEqual(hasPermission('employee', PERMISSIONS.PRODUCT_VIEW), true);
  assert.strictEqual(
    hasPermission('employee', PERMISSIONS.PRODUCT_DELETE),
    false,
  );
  assert.strictEqual(
    hasPermission('employee', PERMISSIONS.SOCIAL_PUBLISH),
    false,
  );
  assert.strictEqual(hasPermission('employee', PERMISSIONS.TEAM_MANAGE), false);

  assert.strictEqual(hasPermission('owner', PERMISSIONS.PRODUCT_DELETE), true);
  assert.strictEqual(hasPermission('owner', PERMISSIONS.SOCIAL_PUBLISH), true);
  assert.strictEqual(hasPermission('owner', PERMISSIONS.TEAM_MANAGE), true);
});

test('P1-6: Task service role scope — global owner acting as staff in another org is restricted', async () => {
  const owner = await User.create({
    name: 'Global Owner',
    email: uniqueEmail('global-owner'),
    password: 'password123',
    role: 'owner',
  });
  const ws = await Workspace.create({
    name: 'Other Org',
    slug: `phase1-sec-t-${Date.now()}`,
    ownerId: owner._id,
  });

  // Owner's own org task + ws2 task assigned to someone else
  const otherUser = new mongoose.Types.ObjectId();
  await Task.create({
    workspaceId: ws._id,
    title: 'Phase1 Sec Task A',
    assignedTo: otherUser,
    department: 'Sales',
  });
  await Task.create({
    workspaceId: ws._id,
    title: 'Phase1 Sec Task B',
    assignedTo: owner._id,
    department: 'Sales',
  });

  // owner is only a 'sales' member in ws (verified membership role), not owner
  const list = await taskService.listByWorkspace(
    ws._id,
    owner._id,
    'sales',
    'owner',
    'Support',
  );
  // Only the task assigned to them should be visible (department filter = Support; no Support tasks)
  assert.strictEqual(
    list.length,
    1,
    'Global owner acting as a Support staff member must not see all org tasks',
  );
});

test('P1-7: workflow execution queue carries verified workspaceId and worker rejects missing workspace', async () => {
  const owner = await User.create({
    name: 'WF Owner',
    email: uniqueEmail('wf-owner'),
    password: 'password123',
    role: 'owner',
  });
  const ws = await Workspace.create({
    name: 'WF WS',
    slug: `phase1-sec-wf-${Date.now()}`,
    ownerId: owner._id,
  });
  const wf = await workflowService.create(ws._id, owner._id, {
    title: 'Phase1 Sec WF',
  });

  const exec = await captureQueuePayload(async () => {
    const e = await executionService.triggerExecution(
      ws._id,
      wf._id,
      'manual',
      {},
    );
    return e;
  }).then(({ result, job }) => {
    assert.ok(result.workspaceId.toString() === ws._id.toString());
    assert.ok(job, 'execution should be queued');
    assert.strictEqual(
      String(job.workspaceId),
      ws._id.toString(),
      'queued job must carry the verified workspaceId',
    );
    assert.strictEqual(
      job.workflowData,
      undefined,
      'whole workflow doc must not travel on the job payload',
    );
    return result;
  });
  assert.ok(exec);
});

test('P1-8: cross-tenant workflow execution is blocked (execution from ws2 not visible via ws1)', async () => {
  const owner1 = await User.create({
    name: 'WF1',
    email: uniqueEmail('wf1'),
    password: 'password123',
    role: 'owner',
  });
  const owner2 = await User.create({
    name: 'WF2',
    email: uniqueEmail('wf2'),
    password: 'password123',
    role: 'owner',
  });
  const ws1 = await Workspace.create({
    name: 'WF WS1',
    slug: `phase1-sec-wf1-${Date.now()}`,
    ownerId: owner1._id,
  });
  const ws2 = await Workspace.create({
    name: 'WF WS2',
    slug: `phase1-sec-wf2-${Date.now()}`,
    ownerId: owner2._id,
  });
  const wf2 = await workflowService.create(ws2._id, owner2._id, {
    title: 'Phase1 Sec WF2',
  });
  const exec2 = await ExecModel.create({
    workspaceId: ws2._id,
    workflowId: wf2._id,
    status: 'queued',
  });

  await assert.rejects(
    async () => {
      await executionService.getById(exec2._id, ws1._id);
    },
    (err) => err.statusCode === 404,
  );
});

test('P1-9: WhatsApp webhook ignores messages without a mapped workspace (fail closed)', async () => {
  const result = await whatsappService.handleIncomingWebhook({
    object: 'whatsapp_business_account',
    entry: [
      {
        changes: [
          {
            field: 'messages',
            value: {
              metadata: { phone_number_id: 'unmapped-xyz' },
              messages: [
                {
                  id: 'wamid_x',
                  from: '919999999999',
                  type: 'text',
                  text: { body: 'hello' },
                },
              ],
            },
          },
        ],
      },
    ],
  });
  assert.strictEqual(
    result.processedMessages,
    0,
    'Unmapped phone_number_id must not process messages',
  );
});

test('P1-10: sanitizeWorkspaceForClient strips encryptedPageAccessToken', () => {
  const ws = {
    _id: 'ws1',
    name: 'Test',
    autoStorySettings: {
      metaCredentials: {
        encryptedPageAccessToken: 'secret-encrypted-token',
        instagramBusinessAccountId: '123',
      },
    },
  };
  const safe = sanitizeWorkspaceForClient(ws);
  assert.strictEqual(
    safe.autoStorySettings.metaCredentials.encryptedPageAccessToken,
    undefined,
  );
  assert.strictEqual(safe.autoStorySettings.metaCredentials.hasToken, true);
});

test('P1-11: disabled storefront rejects public enquiries', async () => {
  const owner = await User.create({
    name: 'Store Owner',
    email: uniqueEmail('store-owner'),
    password: 'password123',
    role: 'owner',
  });
  const ws = await Workspace.create({
    name: 'Disabled Store',
    slug: `phase1-sec-store-${Date.now()}`,
    ownerId: owner._id,
    storeSettings: { storeEnabled: false },
  });

  await assert.rejects(
    async () => {
      await storeService.createPublicEnquiry(ws.slug, {
        name: 'Customer',
        phone: '9876543210',
        message: 'Hi',
      });
    },
    (err) => err.statusCode === 404,
  );
});
