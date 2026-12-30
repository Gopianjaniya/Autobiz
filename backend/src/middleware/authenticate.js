import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { User } from '../modules/users/user.model.js';

export const authenticate = asyncHandler(async(req, res, next) => {
    let token;
    const authHeader = req.headers.authorization;

    if (authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.split(' ')[1];
    }

    if (!token) {
        return next(new AppError('You are not logged in. Please log in to get access.', 401));
    }

    let decoded;
    try {
        decoded = jwt.verify(token, env.JWT_SECRET);
    } catch (err) {
        if (err.name === 'TokenExpiredError') {
            return next(new AppError('Your token has expired! Please log in again.', 401));
        }
        return next(new AppError('Invalid token. Please log in again.', 401));
    }

    if (!decoded || !decoded.id) {
        return next(new AppError('Invalid token payload. Please log in again.', 401));
    }

    let currentUser;
    try {
        currentUser = await User.findById(decoded.id).select('-password');
    } catch (err) {
        // Fail closed on database lookup failure
        return next(new AppError('Authentication service temporarily unavailable. Please try again.', 503));
    }

    if (!currentUser) {
        return next(new AppError('The user belonging to this token no longer exists.', 401));
    }

    // Workspace access (pending approval / revoked membership) is enforced per-workspace
    // in requireWorkspace + authorize, never as a global account lock.

    req.user = currentUser;
    next();
});