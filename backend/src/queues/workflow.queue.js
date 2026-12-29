import { logger } from '../config/logger.js';

class InMemoryQueue {
    constructor(name) {
        this.name = name;
        this.jobs = [];
        this.handlers = [];
    }

    process(handler) {
        this.handlers.push(handler);
    }

    async add(data, opts = {}) {
        const job = {
            id: `job_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            data,
            opts,
            createdAt: new Date()
        };
        this.jobs.push(job);
        logger.debug(`[Queue: ${this.name}] Added job ${job.id}`);

        // Fire immediately in-process
        setImmediate(async() => {
            for (const handler of this.handlers) {
                try {
                    await handler(job);
                } catch (err) {
                    logger.error(`[Queue: ${this.name}] Failed job ${job.id}: ${err.message}`);
                }
            }
        });

        return job;
    }
}

export const workflowQueue = new InMemoryQueue('workflows');