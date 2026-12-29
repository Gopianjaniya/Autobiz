import { notificationQueue } from '../queues/notification.queue.js';
import { logger } from '../config/logger.js';
import { getSocketIO } from '../sockets/socketServer.js';

export const initNotificationWorker = () => {
    notificationQueue.process(async(job) => {
        const { userId, title, message } = job.data;
        logger.info(`Dispatching notification to user ${userId}: ${title}`);

        const io = getSocketIO();
        if (io) {
            io.to(`user_${userId}`).emit('notification:new', {
                title,
                message,
                createdAt: new Date()
            });
        }
    });
};