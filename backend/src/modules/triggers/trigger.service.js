import { Trigger } from './trigger.model.js';
import { v4 as uuidv4 } from 'uuid';
import { AppError } from '../../utils/AppError.js';

export const triggerService = {
    create: async(workspaceId, data) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }

        const triggerData = {
            workspaceId,
            workflowId: data.workflowId,
            type: data.type || 'webhook',
            config: {
                ...data.config,
                webhookEndpoint: `/api/v1/webhooks/${uuidv4()}`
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
