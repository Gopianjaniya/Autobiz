import mongoose from 'mongoose';
import { Server } from 'socket.io';
import { corsOptions } from '../config/cors.js';
import { logger } from '../config/logger.js';
import { socketAuth } from './socketAuth.js';
import { Execution } from '../modules/executions/execution.model.js';
import { Membership } from '../modules/workspaces/membership.model.js';

let io = null;

/**
 * Checks that the socket user may view a given execution:
 * the execution must exist and the user must be an active member of its workspace.
 */
async function canJoinExecution(userId, executionId) {
  if (!mongoose.Types.ObjectId.isValid(executionId)) return false;

  const execution = await Execution.findById(executionId)
    .select('workspaceId')
    .lean();
  if (!execution) return false;

  const membership = await Membership.findOne({
    workspaceId: execution.workspaceId,
    userId,
    membershipStatus: 'active',
  })
    .select('_id')
    .lean();

  return Boolean(membership);
}

export const initSocketServer = (httpServer) => {
  io = new Server(httpServer, {
    cors: corsOptions,
  });

  io.use(socketAuth);

  // Server-side acknowledgement so clients/tests can verify the room join outcome
  io.on('connection', (socket) => {
    logger.info(
      `Socket connected: ${socket.id} (user: ${socket.user?.id || 'anon'})`,
    );

    if (socket.user?.id) {
      socket.join(`user_${socket.user.id}`);
    }

    socket.on('join:execution', async (executionId, ack) => {
      const reply = (payload) => {
        if (typeof ack === 'function') ack(payload);
      };
      try {
        if (!socket.user?.id) {
          socket.emit('execution:error', { message: 'Unauthorized' });
          reply({ joined: false, message: 'Unauthorized' });
          return;
        }
        const allowed = await canJoinExecution(
          socket.user.id,
          String(executionId),
        );
        if (!allowed) {
          socket.emit('execution:error', {
            message: 'Forbidden: no access to this execution',
          });
          reply({ joined: false, message: 'Forbidden' });
          return;
        }
        socket.join(`execution_${executionId}`);
        logger.debug(
          `Socket ${socket.id} joined execution room ${executionId}`,
        );
        reply({ joined: true });
      } catch (err) {
        logger.warn(`join:execution failed for ${executionId}: ${err.message}`);
        socket.emit('execution:error', {
          message: 'Unable to join execution room',
        });
        reply({ joined: false, message: 'Error' });
      }
    });

    socket.on('leave:execution', (executionId) => {
      socket.leave(`execution_${executionId}`);
    });

    socket.on('disconnect', () => {
      logger.info(`Socket disconnected: ${socket.id}`);
    });
  });

  return io;
};

export const getSocketIO = () => io;
