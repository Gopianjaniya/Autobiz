import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export const socketAuth = (socket, next) => {
  const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.split(' ')[1];

  if (!token) {
    logger.debug('Socket connection unauthenticated, continuing in guest mode');
    return next();
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    socket.user = decoded;
    return next();
  } catch (err) {
    logger.warn(`Socket authentication failed: ${err.message}`);
    return next();
  }
};
