import { workflowQueue } from '../queues/workflow.queue.js';
import { workflowEngine } from '../engine/workflowEngine.js';
import { Execution } from '../modules/executions/execution.model.js';
import { Workflow } from '../modules/workflows/workflow.model.js';
import { logger } from '../config/logger.js';
import { getSocketIO } from '../sockets/socketServer.js';

export const initWorkflowWorker = () => {
    workflowQueue.process(async(job) => {
        const { executionId, workflowId, context } = job.data;
        logger.info(`Processing workflow execution job: ${executionId}`);

        let execution;
        try {
            execution = await Execution.findById(executionId);
        } catch {
            // Mock mode
            execution = null;
        }

        let workflow;
        try {
            workflow = await Workflow.findById(workflowId);
        } catch {
            workflow = null;
        }

        if (!workflow) {
            workflow = job.data.workflowData || {
                title: 'Mock Workflow',
                nodes: [{ id: '1', type: 'trigger', title: 'Start' }],
                edges: []
            };
        }

        if (execution) {
            execution.status = 'running';
            execution.startedAt = new Date();
            await execution.save().catch(() => {});
        }

        const io = getSocketIO();
        if (io) {
            io.to(`execution_${executionId}`).emit('execution:started', { executionId });
        }

        const result = await workflowEngine.execute(workflow, context);

        if (execution) {
            execution.status = result.status;
            execution.steps = result.steps;
            execution.durationMs = result.durationMs;
            execution.completedAt = new Date();
            execution.error = result.error;
            await execution.save().catch(() => {});
        }

        if (io) {
            io.to(`execution_${executionId}`).emit('execution:completed', {
                executionId,
                status: result.status,
                steps: result.steps
            });
        }

        logger.info(`Completed workflow execution job: ${executionId} with status: ${result.status}`);
    });
};