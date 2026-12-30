import http from 'http';
import { createApp } from './app.js';
import { env, nodeEnvWasExplicit, hostedEnvDetected } from './config/env.js';
import { logger } from './config/logger.js';
import { connectDatabase } from './config/database.js';
import { initSocketServer } from './sockets/socketServer.js';
import { startWorkers } from './workers/index.js';

const startServer = async() => {
    // Refuse to start without an explicit NODE_ENV when running on a server (production host),
    // so deployed instances never silently fall back to the permissive development defaults.
    if (!nodeEnvWasExplicit && (hostedEnvDetected || process.env.REFUSE_DEFAULT_NODE_ENV === 'true')) {
        throw new Error('Startup refused: NODE_ENV is not set. Set NODE_ENV=production explicitly on the server.');
    }

    const app = createApp();
    const server = http.createServer(app);

    // Initialize WebSockets
    initSocketServer(server);

    // Connect MongoDB (or fallback memory mode)
    await connectDatabase();

    // Initialize Background queue workers
    startWorkers();

    server.listen(env.PORT, () => {
        logger.info(`AutoBiz Backend running on port ${env.PORT} in [${env.NODE_ENV}] mode`);
        logger.info(` API endpoint: http://localhost:${env.PORT}/api/v1`);
    });
};

startServer().catch((err) => {
    logger.error(`Fatal server startup error: ${err.message}`);
    process.exit(1);
});