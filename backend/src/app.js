import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import { corsOptions } from './config/cors.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { rateLimiter } from './middleware/rateLimiter.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFound } from './middleware/notFound.js';
import apiRoutes from './routes/index.js';
import { STORY_ASSETS_DIR } from './modules/store/store.service.js';

export const createApp = () => {
    const app = express();
    // Trust first reverse-proxy hop (Render/Railway/Nginx) so rate-limiting uses real client IPs
    app.set('trust proxy', 1);

    // Core Middlewares
    app.use(helmet());
    app.use(cors(corsOptions));
    app.use(express.json({
        limit: '10mb',
        verify: (req, _res, buf) => {
            req.rawBody = buf;
        }
    }));
    app.use(express.urlencoded({ extended: true, limit: '10mb' }));
    app.use(requestIdMiddleware);

    if (process.env.NODE_ENV !== 'test') {
        app.use(morgan('dev'));
    }

    // Global Rate Limiter
    app.use('/api', rateLimiter);

    // Public static assets (generated 9:16 story images) — must precede the API router
    app.use('/api/v1/store/assets', express.static(STORY_ASSETS_DIR, {
        maxAge: '5m',
        fallthrough: true
    }));

    // Mount API V1
    app.use('/api/v1', apiRoutes);

    // Fallbacks
    app.use(notFound);
    app.use(errorHandler);

    return app;
};