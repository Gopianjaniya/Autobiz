import { Server } from 'socket.io';
import { corsOptions } from '../config/cors.js';
import { logger } from '../config/logger.js';
import { socketAuth } from './socketAuth.js';

let io = null;

export const initSocketServer = (httpServer) => {
  io = new Server(httpServer, {
    cors: corsOptions
  });

  io.use(socketAuth);

  io.on('connection', (socket) => {
    logger.info(`Socket connected: ${socket.id} (user: ${socket.user?.id || 'anon'})`);

    if (socket.user?.id) {
      socket.join(`user_${socket.user.id}`);
    }

    socket.on('join:execution', (executionId) => {
      socket.join(`execution_${executionId}`);
      logger.debug(`Socket ${socket.id} joined execution room ${executionId}`);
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
