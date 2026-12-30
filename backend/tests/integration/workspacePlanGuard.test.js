import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { createApp } from '../../src/app.js';
import { env } from '../../src/config/env.js';
import { User } from '../../src/modules/users/user.model.js';
import { Workspace } from '../../src/modules/workspaces/workspace.model.js';
import { Membership } from '../../src/modules/workspaces/membership.model.js';

let server;
let baseUrl;
let owner;
let ownerToken;
let workspace;

describe('Workspace plan cannot be changed via update API', () => {
  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

    const suffix = Date.now();
    owner = await User.create({
      name: 'Plan Guard Owner',
      email: `plan.guard.${suffix}@plan.autobiz.test`,
      password: 'hashedpassword123',
      role: 'owner',
      status: 'active',
    });
    workspace = await Workspace.create({
      name: 'Plan Guard Store',
      slug: `plan-guard-${suffix}`,
      ownerId: owner._id,
      plan: 'free',
    });
    // update() requires an active owner/admin membership
    await Membership.create({
      workspaceId: workspace._id,
      userId: owner._id,
      role: 'owner',
      category: 'Operations',
      permissions: ['*'],
      membershipStatus: 'active',
    });
    ownerToken = jwt.sign(
      {
        id: owner._id.toString(),
        email: owner.email,
        name: owner.name,
        role: owner.role,
      },
      env.JWT_SECRET,
      { expiresIn: '1h' },
    );
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (mongoose.connection.readyState === 1) {
      await Workspace.deleteOne({ _id: workspace._id });
      await Membership.deleteMany({ workspaceId: workspace._id });
      await User.deleteOne({ _id: owner._id });
      await mongoose.disconnect();
    }
  });

  it('PATCH /workspaces/:id with plan is rejected and plan stays unchanged', async () => {
    const res = await fetch(`${baseUrl}/workspaces/${workspace._id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({ plan: 'enterprise', name: 'Plan Guard Store' }),
    });
    // Validation strips old schema fields; 'plan' must not reach the update and must stay unchanged
    const body = await res.json();
    assert.strictEqual(
      ['success', 'fail'].includes(body.status),
      true,
      'response must be a JSON status',
    );
    assert.ok(
      [200, 400].includes(res.status),
      `unexpected status ${res.status}`,
    );
    const fresh = await Workspace.findById(workspace._id);
    assert.strictEqual(
      fresh.plan,
      'free',
      'plan must not change through PATCH /workspaces/:id',
    );
  });

  it('service layer strips plan even if validation is bypassed', async () => {
    const { workspaceService } =
      await import('../../src/modules/workspaces/workspace.service.js');
    await workspaceService.update(
      workspace._id.toString(),
      owner._id.toString(),
      { plan: 'enterprise', name: 'Plan Guard Store' },
    );
    const fresh = await Workspace.findById(workspace._id);
    assert.strictEqual(
      fresh.plan,
      'free',
      'service must strip plan from update payload',
    );
  });
});
