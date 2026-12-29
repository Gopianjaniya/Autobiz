import { initWorkflowWorker } from './workflow.worker.js';
import { initNotificationWorker } from './notification.worker.js';
import { initAIWorker } from './ai.worker.js';
import { logger } from '../config/logger.js';
import { autoStoryService } from '../modules/autostory/autoStory.service.js';

export const startWorkers = () => {
    logger.info('Initializing background queue workers...');
    initWorkflowWorker();
    initNotificationWorker();
    initAIWorker();
    // 24-hour Instagram & Facebook auto-story scheduler (node-cron, hourly tick)
    autoStoryService.initAutoStoryScheduler();
    logger.info('All queue workers active.');
};