import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { User } from '../modules/users/user.model.js';

/**
 * Socket.IO authentication middleware.
 * Guests are NOT allowed: no token or an invalid token rejects the connection.
 * The user record is loaded so a deleted user cannot keep a live socket.
 */
export const socketAuth = async (socket, next) => {
  const token =
    socket.handshake.auth?.token ||
    socket.handshake.headers?.authorization?.split(' ')[1];

  if (!token) {
    logger.warn('Socket connection rejected: missing token');
    return next(new Error('Unauthorized: authentication token required'));
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    if (!decoded?.id) {
      return next(new Error('Unauthorized: invalid token payload'));
    }

    const user = await User.findById(decoded.id).select(
      '_id email role status',
    );
    if (!user) {
      return next(new Error('Unauthorized: user not found'));
    }

    socket.user = {
      id: user._id.toString(),
      email: user.email,
      role: user.role,
    };
    return next();
  } catch (err) {
    logger.warn(`Socket authentication failed: ${err.message}`);
    return next(new Error('Unauthorized: invalid token'));
  }
};
