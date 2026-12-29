import { aiQueue } from '../queues/ai.queue.js';
import { logger } from '../config/logger.js';
import { aiProvider } from '../integrations/ai.provider.js';

export const initAIWorker = () => {
    aiQueue.process(async(job) => {
        const { prompt, model, taskId } = job.data;
        logger.info(`Processing async AI task ${taskId}`);
        try {
            const response = await aiProvider.generateCompletion(prompt, { model });
            logger.info(`AI task ${taskId} completed`);
            return response;
        } catch (err) {
            logger.error(`AI task ${taskId} failed: ${err.message}`);
        }
    });
};