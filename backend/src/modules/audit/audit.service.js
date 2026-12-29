import { AuditLog } from './auditLog.model.js';
import { AppError } from '../../utils/AppError.js';

export const auditService = {
    log: async({ workspaceId, userId, action, resource, resourceId, metadata, ipAddress }) => {
        return await AuditLog.create({
            workspaceId,
            userId,
            action,
            resource,
            resourceId,
            metadata,
            ipAddress
        });
    },

    listByWorkspace: async(workspaceId) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }
        return await AuditLog.find({ workspaceId }).sort({ createdAt: -1 }).limit(100);
    }
};
