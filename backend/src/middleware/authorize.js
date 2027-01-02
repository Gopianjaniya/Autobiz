import { AppError } from '../utils/AppError.js';
import { hasPermission } from '../security/permissions.js';
import { Membership } from '../modules/workspaces/membership.model.js';

export const authorize = (requiredPermission) => {
    return async(req, res, next) => {
        try {
            if (!req.user || !req.user._id) {
                return next(new AppError('Unauthorized: User not authenticated', 401));
            }

            // Derive role strictly from verified active workspace membership
            let effectiveRole = req.workspaceRole || (req.membership && req.membership.role);

            if (!effectiveRole && req.workspaceId) {
                const membership = await Membership.findOne({
                    workspaceId: req.workspaceId,
                    userId: req.user._id,
                    membershipStatus: 'active'
                });
                if (membership) {
                    effectiveRole = membership.role;
                    req.membership = membership;
                    req.workspaceRole = membership.role;
                }
            }

            // Require active workspace membership for tenant operations; fail closed
            if (!effectiveRole) {
                return next(new AppError('Forbidden: Active workspace membership required for this operation', 403));
            }

            // Owner has full access ONLY within the workspace they are verified owner of.
            // (effectiveRole is derived strictly from the verified Membership above.)
            if (effectiveRole === 'owner') {
                return next();
            }

            if (requiredPermission && !hasPermission(effectiveRole, requiredPermission)) {
                return next(new AppError(`Forbidden: Missing required permission [${requiredPermission}]`, 403));
            }

            next();
        } catch (error) {
            // Fail closed on any exception
            next(error);
        }
    };
};
