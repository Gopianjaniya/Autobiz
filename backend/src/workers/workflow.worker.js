import { workflowQueue } from '../queues/workflow.queue.js';
import { workflowEngine } from '../engine/workflowEngine.js';
import { Execution } from '../modules/executions/execution.model.js';
import { Workflow } from '../modules/workflows/workflow.model.js';
import { logger } from '../config/logger.js';
import { getSocketIO } from '../sockets/socketServer.js';

export const initWorkflowWorker = () => {
  workflowQueue.process(async (job) => {
    const { executionId, workflowId, workspaceId, context } = job.data || {};
    logger.info(`Processing workflow execution job: ${executionId}`);

    // A verified workspaceId is REQUIRED to run a job. Without it we cannot
    // tenant-scope any read/write, so we fail closed instead of executing
    // unscoped (or against an arbitrary workflow).
    if (!workspaceId) {
      logger.error(`Workflow job ${executionId} rejected: missing workspaceId`);
      const looseExecution = await Execution.findById(executionId).catch(
        () => null,
      );
      if (looseExecution) {
        looseExecution.status = 'failed';
        looseExecution.error = 'Missing workspace context';
        looseExecution.completedAt = new Date();
        await looseExecution.save().catch(() => {});
      }
      throw new Error('Workflow job missing workspaceId');
    }

    // Tenant-scoped execution lookup — an execution from another workspace
    // must never be loadable or mutable via this job.
    const execution = await Execution.findOne({
      _id: executionId,
      workspaceId,
    }).catch(() => null);

    // Tenant-scoped workflow lookup. No mock workflow fallback: if the
    // workflow doesn't exist in this workspace the job legitimately fails.
    const workflow = await Workflow.findOne({
      _id: workflowId,
      workspaceId,
    }).catch(() => null);

    if (!workflow) {
      if (execution) {
        execution.status = 'failed';
        execution.error = 'Workflow not found in this workspace';
        execution.completedAt = new Date();
        await execution.save().catch(() => {});
      }
      throw new Error(
        `Workflow ${workflowId} not found in workspace ${workspaceId}`,
      );
    }

    if (execution) {
      execution.status = 'running';
      execution.startedAt = new Date();
      await execution.save().catch(() => {});
    }

    const io = getSocketIO();
    if (io) {
      io.to(`execution_${executionId}`).emit('execution:started', {
        executionId,
      });
    }

    // Build a trusted execution context: force the verified workspaceId so
    // client input can never override tenant identity.
    const trustedContext = {
      ...(context && typeof context === 'object' ? context : {}),
      workspaceId: String(workspaceId),
    };

    const result = await workflowEngine.execute(workflow, trustedContext);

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
        steps: result.steps,
      });
    }

    logger.info(
      `Completed workflow execution job: ${executionId} with status: ${result.status}`,
    );
  });
};
