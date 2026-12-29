import { logger } from '../config/logger.js';
import { redactSecrets } from '../security/secretRedaction.js';

export const errorHandler = (err, req, res, next) => {
    let statusCode = err.statusCode || 500;
    let message = err.message || 'Internal Server Error';

    if (err.name === 'ValidationError') {
        statusCode = 400;
        message = err.message;
    } else if (err.code === 11000) {
        statusCode = 409;
        const field = Object.keys(err.keyValue || {})[0] || 'field';
        message = `Duplicate key error: A record with that ${field} already exists.`;
    } else if (err.name === 'JsonWebTokenError') {
        statusCode = 401;
        message = 'Invalid authentication token.';
    } else if (err.name === 'TokenExpiredError') {
        statusCode = 401;
        message = 'Authentication token expired.';
    }

    logger.error(`${req.method} ${req.originalUrl} - ${statusCode} - ${message}`, {
        requestId: req.id,
        stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
    });

    res.status(statusCode).json({
        status: `${statusCode}`.startsWith('4') ? 'fail' : 'error',
        message,
        details: err.details ? redactSecrets(err.details) : undefined,
        requestId: req.id,
        ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
    });
};