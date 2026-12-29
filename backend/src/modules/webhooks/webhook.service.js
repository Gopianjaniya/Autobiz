import { WebhookEvent } from './webhookEvent.model.js';
import { logger } from '../../config/logger.js';
import { workflowQueue } from '../../queues/workflow.queue.js';
import { Workflow } from '../workflows/workflow.model.js';

export const webhookService = {
    handleIncoming: async(hookPath, payload, headers) => {
        logger.info(`Received webhook for endpoint: ${hookPath}`);

        const workflows = await Workflow.find({ status: 'active' });

        if (workflows.length > 0) {
            const targetWorkflow = workflows[0];
            await workflowQueue.add({
                executionId: 'exec_hook_' + Date.now(),
                workflowId: targetWorkflow._id || targetWorkflow.id,
                workflowData: targetWorkflow,
                context: { webhookPayload: payload, headers }
            });
        }

        return { received: true, timestamp: new Date() };
    }
};
