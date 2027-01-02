import { Trigger } from './trigger.model.js';
import { Workflow } from '../workflows/workflow.model.js';
import crypto from 'crypto';
import { AppError } from '../../utils/AppError.js';

export const triggerService = {
  create: async (workspaceId, data) => {
    if (!workspaceId) {
      throw new AppError('Workspace context is required', 400);
    }
    if (!data?.workflowId) {
      throw new AppError('Workflow is required for a trigger', 400);
    }

    // A trigger may only be attached to a workflow that belongs to the SAME
    // workspace. This prevents cross-tenant trigger/workflow wiring.
    const workflow = await Workflow.findOne({
      _id: data.workflowId,
      workspaceId,
    });
    if (!workflow) {
      throw new AppError('Workflow not found in this workspace', 404);
    }

    // Long unguessable random hook id (48 hex chars = 192 bits of entropy)
    const hookId = crypto.randomBytes(24).toString('hex');

    // server-controlled fields win over any client-supplied values
    const safeConfig = { ...(data.config || {}) };
    delete safeConfig.webhookEndpoint;
    delete safeConfig.workspaceId;

    const triggerData = {
      workspaceId,
      workflowId: workflow._id,
      type: data.type || 'webhook',
      config: {
        ...safeConfig,
        webhookEndpoint: `/api/v1/webhooks/${hookId}`,
      },
      isActive: true,
    };

    return await Trigger.create(triggerData);
  },

  listByWorkspace: async (workspaceId) => {
    if (!workspaceId) {
      throw new AppError('Workspace context is required', 400);
    }
    return await Trigger.find({ workspaceId });
  },
};
