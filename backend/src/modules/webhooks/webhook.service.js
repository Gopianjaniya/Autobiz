import { logger } from '../../config/logger.js';
import { workflowQueue } from '../../queues/workflow.queue.js';
import { Workflow } from '../workflows/workflow.model.js';
import { Trigger } from '../triggers/trigger.model.js';
import { Execution } from '../executions/execution.model.js';
import { AppError } from '../../utils/AppError.js';
import crypto from 'crypto';

// Headers that must never reach workflow action contexts (credentials / platform tokens)
const SENSITIVE_HEADER_NAMES = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'x-api-key',
  'proxy-authorization',
  'x-csrf-token',
  'x-hub-signature',
  'x-hub-signature-256',
]);

function sanitizeHeaders(headers = {}) {
  const clean = {};
  for (const [key, value] of Object.entries(headers || {})) {
    const lower = String(key).toLowerCase();
    if (SENSITIVE_HEADER_NAMES.has(lower)) continue;
    if (
      lower.startsWith('x-autobiz-') ||
      lower.includes('token') ||
      lower.includes('secret') ||
      lower.includes('password')
    ) {
      continue;
    }
    clean[lower] = value;
  }
  return clean;
}

export const webhookService = {
  handleIncoming: async (hookEndpoint, payload, headers) => {
    const requestedId = String(hookEndpoint || '').trim();

    // Route param only carries the hookId (no slashes)
    if (!requestedId || requestedId.length < 16 || requestedId.includes('/')) {
      throw new AppError('Webhook not found', 404);
    }

    const endpointPath = `/api/v1/webhooks/${requestedId}`;

    // Exact match on the stored endpoint; only webhook-type, enabled triggers
    const trigger = await Trigger.findOne({
      type: 'webhook',
      isActive: true,
      'config.webhookEndpoint': endpointPath,
    }).lean();

    if (!trigger || !trigger.workflowId || !trigger.workspaceId) {
      throw new AppError('Webhook not found', 404);
    }

    // Only the trigger's own workflow in the trigger's own workspace, and only if active
    const targetWorkflow = await Workflow.findOne({
      _id: trigger.workflowId,
      workspaceId: trigger.workspaceId,
      status: 'active',
    }).lean();

    if (!targetWorkflow) {
      throw new AppError('Webhook not found', 404);
    }

    const safeHeaders = sanitizeHeaders(headers);

    // Create a real, tenant-scoped Execution record so the worker can load and
    // update it (and so it is visible/tenant-filtered in the dashboard).
    const execution = await Execution.create({
      workspaceId: trigger.workspaceId,
      workflowId: targetWorkflow._id,
      triggerType: 'webhook',
      status: 'queued',
      context: { webhookPayload: payload, headers: safeHeaders },
      steps: (targetWorkflow.nodes || []).map((n) => ({
        nodeId: n.id,
        nodeTitle: n.title,
        status: 'pending',
      })),
    });

    await workflowQueue.add({
      executionId: execution._id.toString(),
      workflowId: targetWorkflow._id.toString(),
      workspaceId: trigger.workspaceId.toString(),
      context: {
        webhookPayload: payload,
        headers: safeHeaders,
      },
    });

    logger.info(
      `Webhook triggered workflow ${targetWorkflow._id} in workspace ${trigger.workspaceId}`,
    );

    return { received: true, executionId: execution._id, timestamp: new Date() };
  },
};
