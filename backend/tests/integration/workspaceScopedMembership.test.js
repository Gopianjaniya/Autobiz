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
import { JoinRequest } from '../../src/modules/workspaces/joinRequest.model.js';
import { teamService } from '../../src/modules/team/team.service.js';
import { workspaceService } from '../../src/modules/workspaces/workspace.service.js';
import { authService } from '../../src/modules/auth/auth.service.js';
import { resolveRoleScope } from '../../src/modules/tasks/task.service.js';
import { hashPassword } from '../../src/security/password.js';

let server;
let baseUrl;
const createdUserIds = [];
const createdWorkspaceIds = [];

const makeToken = (user) =>
  jwt.sign(
    {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      role: user.role,
    },
    env.JWT_SECRET,
    { expiresIn: '1h' },
  );

const api = (path, options = {}) =>
  fetch(`${baseUrl}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

describe('Workspace-scoped membership status (no cross-workspace lockout)', () => {
  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
  });

  after(async () => {
    if (mongoose.connection.readyState === 1) {
      await JoinRequest.deleteMany({
        workspaceId: { $in: createdWorkspaceIds },
      });
      await Membership.deleteMany({
        workspaceId: { $in: createdWorkspaceIds },
      });
      await Workspace.deleteMany({ _id: { $in: createdWorkspaceIds } });
      await User.deleteMany({ _id: { $in: createdUserIds } });
      await mongoose.disconnect();
    }
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  it('revoked membership in one workspace blocks only that workspace, not login or other workspaces', async () => {
    const suffix = Date.now() + '-' + Math.random().toString(36).slice(2, 7);
    const owner = await User.create({
      name: 'Scoped Owner',
      email: `scoped.owner.${suffix}@scope.autobiz.test`,
      password: 'hashedpassword123',
      role: 'owner',
      status: 'active',
    });
    const member = await User.create({
      name: 'Scoped Member',
      email: `scoped.member.${suffix}@scope.autobiz.test`,
      password: await hashPassword('hashedpassword123'),
      role: 'employee',
      status: 'inactive',
    });
    createdUserIds.push(owner._id, member._id);

    const wsA = await Workspace.create({
      name: 'Scoped WS A',
      slug: `scoped-a-${suffix}`,
      ownerId: owner._id,
    });
    const wsB = await Workspace.create({
      name: 'Scoped WS B',
      slug: `scoped-b-${suffix}`,
      ownerId: owner._id,
    });
    createdWorkspaceIds.push(wsA._id, wsB._id);

    await Membership.create([
      {
        workspaceId: wsA._id,
        userId: owner._id,
        role: 'owner',
        category: 'Operations',
        permissions: ['*'],
        membershipStatus: 'active',
      },
      {
        workspaceId: wsB._id,
        userId: owner._id,
        role: 'owner',
        category: 'Operations',
        permissions: ['*'],
        membershipStatus: 'active',
      },
      {
        workspaceId: wsA._id,
        userId: member._id,
        role: 'employee',
        category: 'Sales',
        permissions: ['enquiries:view'],
        membershipStatus: 'active',
      },
      {
        workspaceId: wsB._id,
        userId: member._id,
        role: 'employee',
        category: 'Sales',
        permissions: ['enquiries:view'],
        membershipStatus: 'revoked',
      },
    ]);

    // Login must succeed even though global user flag says inactive (one workspace revoked it)
    const login = await api('/auth/login', {
      method: 'POST',
      body: { email: member.email, password: 'hashedpassword123' },
    });
    assert.strictEqual(
      login.status,
      200,
      'login must not be blocked by a workspace-scoped revocation',
    );

    const memberToken = makeToken(member);

    // Active workspace A is accessible
    const resA = await api('/products?page=1&limit=1', {
      headers: {
        Authorization: `Bearer ${memberToken}`,
        'X-Workspace-Id': wsA._id.toString(),
      },
    });
    assert.notStrictEqual(
      resA.status,
      403,
      'active workspace A must remain accessible',
    );

    // Revoked workspace B is denied (membershipStatus checked in requireWorkspace)
    const resB = await api('/products?page=1&limit=1', {
      headers: {
        Authorization: `Bearer ${memberToken}`,
        'X-Workspace-Id': wsB._id.toString(),
      },
    });
    assert.strictEqual(resB.status, 403, 'revoked workspace B must return 403');
  });

  it('team deactivate is workspace-scoped and does not flip the global user account', async () => {
    const suffix = Date.now() + '-' + Math.random().toString(36).slice(2, 7);
    const owner = await User.create({
      name: 'Team Owner',
      email: `team.owner.${suffix}@scope.autobiz.test`,
      password: 'hashedpassword123',
      role: 'owner',
    });
    const employee = await User.create({
      name: 'Team Employee',
      email: `team.emp.${suffix}@scope.autobiz.test`,
      password: 'hashedpassword123',
      role: 'employee',
      status: 'active',
      isActive: true,
    });
    createdUserIds.push(owner._id, employee._id);

    const ws = await Workspace.create({
      name: 'Team Scope WS',
      slug: `team-scope-${suffix}`,
      ownerId: owner._id,
    });
    createdWorkspaceIds.push(ws._id);

    await Membership.create([
      {
        workspaceId: ws._id,
        userId: owner._id,
        role: 'owner',
        category: 'Operations',
        permissions: ['*'],
        membershipStatus: 'active',
      },
      {
        workspaceId: ws._id,
        userId: employee._id,
        role: 'employee',
        category: 'Sales',
        permissions: ['enquiries:view'],
        membershipStatus: 'active',
      },
    ]);

    const membership = await Membership.findOne({
      workspaceId: ws._id,
      userId: employee._id,
    });
    await teamService.deactivate(
      membership._id.toString(),
      ws._id.toString(),
      owner._id.toString(),
    );

    const freshUser = await User.findById(employee._id);
    assert.strictEqual(
      freshUser.status,
      'active',
      'global user status must stay active',
    );

    const freshMembership = await Membership.findById(membership._id);
    assert.strictEqual(
      freshMembership.membershipStatus,
      'revoked',
      'membership must be revoked',
    );
  });

  it('submitJoinRequest / rejectJoinRequest do not lock the user account globally', async () => {
    const suffix = Date.now() + '-' + Math.random().toString(36).slice(2, 7);
    const owner = await User.create({
      name: 'Join Owner',
      email: `join.owner.${suffix}@scope.autobiz.test`,
      password: 'hashedpassword123',
      role: 'owner',
    });
    const applicant = await User.create({
      name: 'Join Applicant',
      email: `join.app.${suffix}@scope.autobiz.test`,
      password: 'hashedpassword123',
      role: 'employee',
      status: 'active',
      isActive: true,
    });
    createdUserIds.push(owner._id, applicant._id);

    const ws = await Workspace.create({
      name: 'Join Scope WS',
      slug: `join-scope-${suffix}`,
      ownerId: owner._id,
    });
    createdWorkspaceIds.push(ws._id);

    await Membership.create({
      workspaceId: ws._id,
      userId: owner._id,
      role: 'owner',
      category: 'Operations',
      permissions: ['*'],
      membershipStatus: 'active',
    });

    await workspaceService.submitJoinRequest(applicant._id, ws._id.toString(), {
      requestedCategory: 'Sales',
    });
    const afterSubmit = await User.findById(applicant._id);
    assert.strictEqual(
      afterSubmit.status,
      'active',
      'submitting join request must not set account pending',
    );

    const req = await JoinRequest.findOne({
      workspaceId: ws._id,
      userId: applicant._id,
    });
    await workspaceService.rejectJoinRequest(
      ws._id.toString(),
      req._id.toString(),
      owner._id.toString(),
      { reason: 'no' },
    );
    const afterReject = await User.findById(applicant._id);
    assert.strictEqual(
      afterReject.status,
      'active',
      'rejecting join request must not set account inactive',
    );
  });

  it('revoked owner cannot resurrect access: team management, join-request management, workspace list', async () => {
    const suffix = Date.now() + '-' + Math.random().toString(36).slice(2, 7);
    const owner = await User.create({
      name: 'Revoked Owner',
      email: `revoked.owner.${suffix}@scope.autobiz.test`,
      password: await hashPassword('hashedpassword123'),
      role: 'owner',
    });
    createdUserIds.push(owner._id);

    const ws = await Workspace.create({
      name: 'Revoked Owner WS',
      slug: `revoked-owner-${suffix}`,
      ownerId: owner._id,
    });
    createdWorkspaceIds.push(ws._id);

    await Membership.create({
      workspaceId: ws._id,
      userId: owner._id,
      role: 'owner',
      category: 'Operations',
      permissions: ['*'],
      membershipStatus: 'revoked',
    });

    // Team management must reject the revoked owner (no ownerId fallback)
    await assert.rejects(
      () => teamService.list(ws._id.toString(), owner._id.toString()),
      /Forbidden/,
      'revoked owner must not manage team',
    );

    // Join-request management must reject the revoked owner too
    await assert.rejects(
      () => workspaceService.listJoinRequests(ws._id.toString(), owner._id.toString()),
      /Forbidden/,
      'revoked owner must not list join requests',
    );

    // Workspace list must not re-create an active membership for the revoked owner
    const list = await workspaceService.getAllForUser(owner._id.toString());
    assert.strictEqual(list.length, 0, 'revoked owner gets no workspaces back');
    const activeAfter = await Membership.findOne({
      workspaceId: ws._id,
      userId: owner._id,
      membershipStatus: 'active',
    });
    assert.strictEqual(activeAfter, null, 'no active membership was auto-created');
  });

  it('resolveRoleScope: global role never elevates; missing role context is not an employee', () => {
    // Global owner in another org, workspace role employee -> restricted
    const employee = resolveRoleScope({ userRole: 'sales', globalRole: 'owner', userDepartment: 'Sales' });
    assert.strictEqual(employee.isOwnerOrAdmin, false);
    assert.strictEqual(employee.isEmployee, true);
    assert.strictEqual(employee.effectiveDept, 'Sales');

    // Global admin with no workspace role -> internal/service call, no employee scoping
    const service = resolveRoleScope({ userRole: null, globalRole: 'admin' });
    assert.strictEqual(service.isOwnerOrAdmin, false);
    assert.strictEqual(service.isEmployee, false);

    // Workspace owner -> full access
    const owner = resolveRoleScope({ userRole: 'owner', globalRole: 'employee' });
    assert.strictEqual(owner.isOwnerOrAdmin, true);
    assert.strictEqual(owner.isEmployee, false);
  });

  it('login does not mint a new workspace for an owner whose own workspace membership was revoked', async () => {
    const suffix = Date.now() + '-' + Math.random().toString(36).slice(2, 7);
    const owner = await User.create({
      name: 'Login Revoked Owner',
      email: `login.revoked.${suffix}@scope.autobiz.test`,
      password: await hashPassword('hashedpassword123'),
      role: 'owner',
      status: 'active',
    });
    const ws = await Workspace.create({
      name: 'Login Revoked WS',
      slug: `login-revoked-${suffix}`,
      ownerId: owner._id,
    });
    createdUserIds.push(owner._id);
    createdWorkspaceIds.push(ws._id);
    await Membership.create({
      workspaceId: ws._id,
      userId: owner._id,
      role: 'owner',
      category: 'Operations',
      permissions: ['*'],
      membershipStatus: 'revoked',
    });

    const result = await authService.login({
      email: owner.email,
      password: 'hashedpassword123',
    });
    assert.ok(result.token, 'login itself still succeeds');
    assert.strictEqual(result.workspace, null, 'revoked owner must not get a workspace on login');
    const active = await Membership.findOne({
      userId: owner._id,
      membershipStatus: 'active',
    });
    assert.strictEqual(active, null, 'no new active membership created');
  });
});
