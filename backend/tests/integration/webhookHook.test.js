import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import mongoose from 'mongoose';

import { env } from '../../src/config/env.js';
import { createApp } from '../../src/app.js';
import { workflowQueue } from '../../src/queues/workflow.queue.js';
import { User } from '../../src/modules/users/user.model.js';
import { Workspace } from '../../src/modules/workspaces/workspace.model.js';
import { Membership } from '../../src/modules/workspaces/membership.model.js';
import { Workflow } from '../../src/modules/workflows/workflow.model.js';
import { Trigger } from '../../src/modules/triggers/trigger.model.js';
import { triggerService } from '../../src/modules/triggers/trigger.service.js';
import { webhookService } from '../../src/modules/webhooks/webhook.service.js';

let server;
let baseUrl;
let ownerA;
let workspaceA;
let ownerB;
let workspaceB;
let activeWorkflowA;
let activeTriggerA;
let draftWorkflowA;
let draftTriggerA;
let workflowB;
let triggerB;
const createdUserIds = [];
const createdWorkspaceIds = [];

const captureJobs = (state, rawAdd, data, opts) => {
  state.jobs.push(data);
  return rawAdd.call(workflowQueue, data, opts);
};

const spyQueueAdd = async (fn) => {
  const state = { jobs: [] };
  const rawAdd = workflowQueue.add.bind(workflowQueue);
  workflowQueue.add = (data, opts) => captureJobs(state, rawAdd, data, opts);
  try {
    await fn(state);
  } finally {
    workflowQueue.add = rawAdd;
  }
};

const randomHookId = () => crypto.randomBytes(24).toString('hex');

const postWebhook = (hookId, headers = {}) =>
  fetch(`${baseUrl}/webhooks/${hookId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ event: 'test.order.created', orderId: 42 }),
  });

describe('Webhook hookId isolation & safe context', () => {
  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

    const suffix = Date.now() + '-' + Math.random().toString(36).slice(2, 8);

    ownerA = await User.create({
      name: 'Hook Owner A',
      email: `hook.owner.a.${suffix}@golive.autobiz.test`,
      password: 'hashedpassword123',
      role: 'owner',
      status: 'active',
    });
    ownerB = await User.create({
      name: 'Hook Owner B',
      email: `hook.owner.b.${suffix}@golive.autobiz.test`,
      password: 'hashedpassword123',
      role: 'owner',
      status: 'active',
    });
    createdUserIds.push(ownerA._id, ownerB._id);

    workspaceA = await Workspace.create({
      name: 'Hook Store A',
      slug: `hook-store-a-${suffix}`,
      ownerId: ownerA._id,
    });
    workspaceB = await Workspace.create({
      name: 'Hook Store B',
      slug: `hook-store-b-${suffix}`,
      ownerId: ownerB._id,
    });
    createdWorkspaceIds.push(workspaceA._id, workspaceB._id);

    await Membership.create([
      {
        workspaceId: workspaceA._id,
        userId: ownerA._id,
        role: 'owner',
        category: 'Operations',
        permissions: ['*'],
        membershipStatus: 'active',
      },
      {
        workspaceId: workspaceB._id,
        userId: ownerB._id,
        role: 'owner',
        category: 'Operations',
        permissions: ['*'],
        membershipStatus: 'active',
      },
    ]);

    activeWorkflowA = await Workflow.create({
      workspaceId: workspaceA._id,
      createdBy: ownerA._id,
      title: 'Active Workflow A',
      status: 'active',
      nodes: [
        {
          id: 'node_1',
          type: 'trigger',
          title: 'Webhook Trigger',
          actionType: 'webhook',
        },
        {
          id: 'node_2',
          type: 'action',
          title: 'AI Summary',
          actionType: 'ai_generate',
        },
      ],
      edges: [{ id: 'e1', source: 'node_1', target: 'node_2' }],
    });

    draftWorkflowA = await Workflow.create({
      workspaceId: workspaceA._id,
      createdBy: ownerA._id,
      title: 'Draft Workflow A',
      status: 'draft',
      nodes: [
        {
          id: 'node_1',
          type: 'trigger',
          title: 'Webhook Trigger',
          actionType: 'webhook',
        },
      ],
      edges: [],
    });

    workflowB = await Workflow.create({
      workspaceId: workspaceB._id,
      createdBy: ownerB._id,
      title: 'Active Workflow B',
      status: 'active',
      nodes: [
        {
          id: 'node_1',
          type: 'trigger',
          title: 'Webhook Trigger',
          actionType: 'webhook',
        },
      ],
      edges: [],
    });

    activeTriggerA = await Trigger.create({
      workspaceId: workspaceA._id,
      workflowId: activeWorkflowA._id,
      type: 'webhook',
      config: { webhookEndpoint: `/api/v1/webhooks/${randomHookId()}` },
      isActive: true,
    });

    draftTriggerA = await Trigger.create({
      workspaceId: workspaceA._id,
      workflowId: draftWorkflowA._id,
      type: 'webhook',
      config: { webhookEndpoint: `/api/v1/webhooks/${randomHookId()}` },
      isActive: true,
    });

    triggerB = await Trigger.create({
      workspaceId: workspaceB._id,
      workflowId: workflowB._id,
      type: 'webhook',
      config: { webhookEndpoint: `/api/v1/webhooks/${randomHookId()}` },
      isActive: true,
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState === 1) {
      await Trigger.deleteMany({ workspaceId: { $in: createdWorkspaceIds } });
      await Workflow.deleteMany({ workspaceId: { $in: createdWorkspaceIds } });
      await Membership.deleteMany({
        workspaceId: { $in: createdWorkspaceIds },
      });
      await Workspace.deleteMany({ _id: { $in: createdWorkspaceIds } });
      await User.deleteMany({ _id: { $in: createdUserIds } });
      await mongoose.disconnect();
    }
  });

  it('wrong/unknown hookId returns 404 and triggers nothing', async () => {
    await spyQueueAdd(async (state) => {
      const res = await postWebhook('wrong-hook-id-1234567890abcdef');
      assert.equal(res.status, 404);
      const body = await res.json();
      assert.equal(body.status, 'fail');
      assert.equal(body.message, 'Webhook not found');
      assert.equal(state.jobs.length, 0);
    });
  });

  it('inactive workflow behind an active trigger returns 404 and does not run', async () => {
    await spyQueueAdd(async (state) => {
      const hookId = draftTriggerA.config.webhookEndpoint.split('/').pop();
      const res = await postWebhook(hookId);
      assert.equal(res.status, 404);
      const body = await res.json();
      assert.equal(body.message, 'Webhook not found');
      assert.equal(state.jobs.length, 0);
    });
  });

  it('hook of workspace B runs only workflow B, never workspace A workflows', async () => {
    await spyQueueAdd(async (state) => {
      const hookId = triggerB.config.webhookEndpoint.split('/').pop();
      const res = await postWebhook(hookId);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.status, 'success');
      assert.equal(state.jobs.length, 1);
      assert.equal(String(state.jobs[0].workflowId), String(workflowB._id));
      // Tenant context travels on the job itself so the worker can scope every load.
      assert.equal(String(state.jobs[0].workspaceId), String(workspaceB._id));
    });
  });

  it('hook of workspace A runs only workflow A and strips sensitive headers from context', async () => {
    await spyQueueAdd(async (state) => {
      const hookId = activeTriggerA.config.webhookEndpoint.split('/').pop();
      const res = await postWebhook(hookId, {
        Authorization: 'Bearer super-secret-token',
        Cookie: 'session=secret-cookie',
        'X-API-Key': 'api-key-secret',
        'X-Custom-Header': 'keep-me',
      });
      assert.equal(res.status, 200);
      assert.equal(state.jobs.length, 1);

      const job = state.jobs[0];
      assert.equal(String(job.workflowId), String(activeWorkflowA._id));
      assert.equal(String(job.workspaceId), String(workspaceA._id));
      assert.equal(job.context.workspaceId, undefined, 'client payload must not carry workspaceId in context');
      assert.deepEqual(job.context.webhookPayload, {
        event: 'test.order.created',
        orderId: 42,
      });

      const headerKeys = Object.keys(job.context.headers).map((k) =>
        k.toLowerCase(),
      );
      assert.ok(
        !headerKeys.includes('authorization'),
        'authorization header must be stripped',
      );
      assert.ok(
        !headerKeys.includes('cookie'),
        'cookie header must be stripped',
      );
      assert.ok(
        !headerKeys.includes('x-api-key'),
        'x-api-key header must be stripped',
      );
      assert.equal(job.context.headers['x-custom-header'], 'keep-me');
    });
  });

  it('deactivated trigger returns 404 even when its workflow is active', async () => {
    await Trigger.updateOne(
      { _id: activeTriggerA._id },
      { $set: { isActive: false } },
    );
    try {
      await spyQueueAdd(async (state) => {
        const hookId = activeTriggerA.config.webhookEndpoint.split('/').pop();
        const res = await postWebhook(hookId);
        assert.equal(res.status, 404);
        assert.equal(state.jobs.length, 0);
      });
    } finally {
      await Trigger.updateOne(
        { _id: activeTriggerA._id },
        { $set: { isActive: true } },
      );
    }
  });

  it('triggerService.create generates a long random hookId (not a short UUID)', async () => {
    const trigger = await triggerService.create(workspaceA._id, {
      workflowId: activeWorkflowA._id,
      type: 'webhook',
    });
    const hookId = trigger.config.webhookEndpoint.split('/').pop();
    assert.match(hookId, /^[a-f0-9]{48}$/);
    assert.ok(hookId.length >= 32);
    await Trigger.deleteOne({ _id: trigger._id });
  });

  it('handleIncoming rejects a malformed/short hookId directly with 404', async () => {
    await assert.rejects(
      () => webhookService.handleIncoming('short', {}, {}),
      (err) => err.statusCode === 404,
    );
  });

  it('/meta and /whatsapp routes remain reachable (not swallowed by /:hookId)', async () => {
    const metaRes = await fetch(
      `${baseUrl}/webhooks/meta?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=x`,
    );
    // Wrong verify token => 403 from meta controller (route resolved correctly)
    assert.equal(metaRes.status, 403);

    const waRes = await fetch(
      `${baseUrl}/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=x`,
    );
    assert.equal(waRes.status, 403);
  });
});
