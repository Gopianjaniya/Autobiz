import http from 'http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { connectDatabase } from './config/database.js';
import { initSocketServer } from './sockets/socketServer.js';
import { startWorkers } from './workers/index.js';

const startServer = async() => {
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