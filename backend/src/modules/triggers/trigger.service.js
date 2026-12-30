import { Trigger } from './trigger.model.js';
import crypto from 'crypto';
import { AppError } from '../../utils/AppError.js';

export const triggerService = {
    create: async(workspaceId, data) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }

        // Long unguessable random hook id (48 hex chars = 192 bits of entropy)
        const hookId = crypto.randomBytes(24).toString('hex');

        const triggerData = {
            workspaceId,
            workflowId: data.workflowId,
            type: data.type || 'webhook',
            config: {
                ...data.config,
                webhookEndpoint: `/api/v1/webhooks/${hookId}`
            },
            isActive: true
        };

        return await Trigger.create(triggerData);
    },

    listByWorkspace: async(workspaceId) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }
        return await Trigger.find({ workspaceId });
    }
};
