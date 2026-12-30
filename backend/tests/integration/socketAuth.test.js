import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { io as ioClient } from 'socket.io-client';
import { initSocketServer } from '../../src/sockets/socketServer.js';
import { env } from '../../src/config/env.js';
import { User } from '../../src/modules/users/user.model.js';
import { Workspace } from '../../src/modules/workspaces/workspace.model.js';
import { Membership } from '../../src/modules/workspaces/membership.model.js';
import { Execution } from '../../src/modules/executions/execution.model.js';
import { Workflow } from '../../src/modules/workflows/workflow.model.js';

let httpServer;
let url;
const createdUserIds = [];
const createdWorkspaceIds = [];
const sockets = [];

const connectSocket = (token) =>
  new Promise((resolve) => {
    const s = ioClient(url, {
      transports: ['websocket'],
      reconnection: false,
      auth: token ? { token } : {},
    });
    sockets.push(s);
    s.on('connect', () => resolve({ socket: s, connected: true }));
    s.on('connect_error', (err) =>
      resolve({ socket: s, connected: false, error: err }),
    );
  });

const joinExecution = (socket, executionId) =>
  new Promise((resolve) => {
    socket.emit('join:execution', executionId, (payload) => {
      resolve(payload || { joined: false });
    });
    setTimeout(() => resolve({ joined: false, timeout: true }), 2000);
  });

describe('Socket.IO authentication and execution room authorization', () => {
  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    httpServer = http.createServer();
    initSocketServer(httpServer);
    await new Promise((resolve) => httpServer.listen(0, resolve));
    url = `http://127.0.0.1:${httpServer.address().port}`;
  });

  after(async () => {
    for (const s of sockets) s.close();
    if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
    if (mongoose.connection.readyState === 1) {
      await Execution.deleteMany({ workspaceId: { $in: createdWorkspaceIds } });
      await Workflow.deleteMany({ workspaceId: { $in: createdWorkspaceIds } });
      await Membership.deleteMany({
        workspaceId: { $in: createdWorkspaceIds },
      });
      await Workspace.deleteMany({ _id: { $in: createdWorkspaceIds } });
      await User.deleteMany({ _id: { $in: createdUserIds } });
      await mongoose.disconnect();
    }
  });

  it('rejects unauthenticated socket connections', async () => {
    const result = await connectSocket(null);
    assert.strictEqual(
      result.connected,
      false,
      'unauthenticated socket must be rejected',
    );
  });

  it('rejects socket connections with an invalid token', async () => {
    const result = await connectSocket('not-a-valid-jwt');
    assert.strictEqual(
      result.connected,
      false,
      'invalid token socket must be rejected',
    );
  });

  it('member of workspace can join its execution room; other workspace user cannot', async () => {
    const suffix = Date.now() + '-' + Math.random().toString(36).slice(2, 7);
    const ownerA = await User.create({
      name: 'Socket Owner A',
      email: `socket.owner.a.${suffix}@sock.autobiz.test`,
      password: 'hashedpassword123',
      role: 'owner',
    });
    const ownerB = await User.create({
      name: 'Socket Owner B',
      email: `socket.owner.b.${suffix}@sock.autobiz.test`,
      password: 'hashedpassword123',
      role: 'owner',
    });
    createdUserIds.push(ownerA._id, ownerB._id);

    const wsA = await Workspace.create({
      name: 'Socket WS A',
      slug: `socket-a-${suffix}`,
      ownerId: ownerA._id,
    });
    const wsB = await Workspace.create({
      name: 'Socket WS B',
      slug: `socket-b-${suffix}`,
      ownerId: ownerB._id,
    });
    createdWorkspaceIds.push(wsA._id, wsB._id);

    await Membership.create([
      {
        workspaceId: wsA._id,
        userId: ownerA._id,
        role: 'owner',
        category: 'Operations',
        permissions: ['*'],
        membershipStatus: 'active',
      },
      {
        workspaceId: wsB._id,
        userId: ownerB._id,
        role: 'owner',
        category: 'Operations',
        permissions: ['*'],
        membershipStatus: 'active',
      },
    ]);

    const workflowA = await Workflow.create({
      workspaceId: wsA._id,
      createdBy: ownerA._id,
      title: 'Socket Workflow A',
      status: 'active',
      nodes: [{ id: 'n1', type: 'trigger', title: 'Start' }],
      edges: [],
    });

    const executionA = await Execution.create({
      workspaceId: wsA._id,
      workflowId: workflowA._id,
      status: 'queued',
      context: {},
    });

    const tokenA = jwt.sign(
      { id: ownerA._id.toString(), email: ownerA.email, role: ownerA.role },
      env.JWT_SECRET,
      { expiresIn: '1h' },
    );
    const tokenB = jwt.sign(
      { id: ownerB._id.toString(), email: ownerB.email, role: ownerB.role },
      env.JWT_SECRET,
      { expiresIn: '1h' },
    );

    // Owner A (workspace member) can join execution room of workspace A
    const resA = await connectSocket(tokenA);
    assert.strictEqual(
      resA.connected,
      true,
      'valid authenticated socket connects',
    );
    const joinA = await joinExecution(resA.socket, executionA._id.toString());
    assert.strictEqual(
      joinA.joined,
      true,
      'workspace member must join own execution room',
    );

    // Owner B (different workspace) cannot join workspace A's execution room
    const resB = await connectSocket(tokenB);
    assert.strictEqual(
      resB.connected,
      true,
      'valid authenticated socket connects',
    );
    const joinB = await joinExecution(resB.socket, executionA._id.toString());
    assert.strictEqual(
      joinB.joined,
      false,
      'other workspace user must NOT join execution room',
    );
  });
});
