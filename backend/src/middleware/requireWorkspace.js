import mongoose from 'mongoose';
import { AppError } from '../utils/AppError.js';
import { Workspace } from '../modules/workspaces/workspace.model.js';
import { Membership } from '../modules/workspaces/membership.model.js';

export const requireWorkspace = async(req, res, next) => {
    try {
        const workspaceId = req.headers['x-workspace-id'] || req.params.workspaceId || req.query.workspaceId;

        if (!workspaceId) {
            return next(new AppError('Header X-Workspace-Id is required for this operation', 400));
        }

        if (!mongoose.Types.ObjectId.isValid(workspaceId)) {
            return next(new AppError('Invalid workspace identifier format', 400));
        }

        if (!req.user || !req.user._id) {
            return next(new AppError('Unauthorized: User authentication required before workspace verification', 401));
        }

        // Validate workspace existence
        const workspace = await Workspace.findById(workspaceId);
        if (!workspace) {
            return next(new AppError('Workspace not found', 404));
        }

        // Validate active membership for the authenticated user
        let membership = await Membership.findOne({
            workspaceId: workspace._id,
            userId: req.user._id
        });

        // Auto-heal owner membership if user is the verified creator/owner of the workspace
        if (!membership && workspace.ownerId && workspace.ownerId.toString() === req.user._id.toString()) {
            membership = await Membership.create({
                workspaceId: workspace._id,
                userId: req.user._id,
                role: 'owner',
                category: 'Operations',
                permissions: ['*'],
                membershipStatus: 'active'
            });
        }

        if (!membership) {
            return next(new AppError('Forbidden: You are not a member of this workspace', 403));
        }

        // Membership status is workspace-scoped: only active members may access this workspace
        if (membership.membershipStatus && membership.membershipStatus !== 'active') {
            const msg = membership.membershipStatus === 'revoked'
                ? 'Forbidden: Your access to this workspace has been revoked'
                : 'Forbidden: Your membership in this workspace is not active';
            return next(new AppError(msg, 403));
        }

        // Attach verified, trusted workspace and membership context
        req.workspace = workspace;
        req.workspaceId = workspace._id.toString();
        req.membership = membership;
        req.workspaceRole = membership.role;

        next();
    } catch (error) {
        // Fail closed on any database/server errors
        next(error);
    }
};
