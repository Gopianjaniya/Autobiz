import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { hashPassword, comparePassword } from '../../security/password.js';
import { authRepository } from './auth.repository.js';
import { AppError } from '../../utils/AppError.js';
import { Workspace } from '../workspaces/workspace.model.js';
import { Membership } from '../workspaces/membership.model.js';
import { JoinRequest } from '../workspaces/joinRequest.model.js';

export const authService = {
    register: async({ name, email, password, phone, role }) => {
        const existing = await authRepository.findUserByEmail(email);
        if (existing) {
            throw new AppError('An account with this email already exists', 409);
        }

        const userRole = role || 'owner';
        const hashedPassword = await hashPassword(password);
        const user = await authRepository.createUser({
            name,
            email,
            password: hashedPassword,
            phone: phone || '',
            role: userRole,
            isEmailVerified: true
        });

        let workspace = null;
        // Only business owners create a default owned workspace on registration
        if (userRole === 'owner') {
            const slug = `${name.toLowerCase().replace(/[^a-z0-9]/g, '-')}-workspace-${Date.now().toString().slice(-4)}`;
            workspace = await Workspace.create({
                name: `${name}'s Workspace`,
                slug,
                ownerId: user._id
            });

            await Membership.create({
                workspaceId: workspace._id,
                userId: user._id,
                role: 'owner',
                category: 'Operations',
                permissions: ['*'],
                membershipStatus: 'active'
            });
        }

        const token = jwt.sign(
            { id: user._id, email: user.email, name: user.name, role: user.role },
            env.JWT_SECRET,
            { expiresIn: env.JWT_EXPIRES_IN }
        );

        return {
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                phone: user.phone || '',
                role: user.role
            },
            workspace
        };
    },

    login: async({ email, password }) => {
        const user = await authRepository.findUserByEmail(email);
        if (!user) {
            throw new AppError('Invalid email or password', 401);
        }

        if (user.status === 'pending') {
            throw new AppError('Your account is awaiting Owner approval.', 403);
        }
        if (user.status === 'inactive' || user.isActive === false) {
            throw new AppError('403 Forbidden: Your workspace access has been revoked.', 403);
        }

        const isValid = await comparePassword(password, user.password);
        if (!isValid) {
            throw new AppError('Invalid email or password', 401);
        }

        const token = jwt.sign(
            { id: user._id, email: user.email, name: user.name, role: user.role },
            env.JWT_SECRET,
            { expiresIn: env.JWT_EXPIRES_IN }
        );

        // Fetch user active workspace membership
        let workspace = null;
        const membership = await Membership.findOne({ userId: user._id, membershipStatus: 'active' }).sort({ createdAt: -1 });
        if (membership) {
            const wsDoc = await Workspace.findById(membership.workspaceId);
            if (wsDoc) {
                const wsObj = wsDoc.toObject ? wsDoc.toObject() : wsDoc;
                workspace = {
                    ...wsObj,
                    role: membership.role || user.role,
                    category: membership.category || 'General',
                    permissions: membership.permissions || []
                };
            }
        }
        if (!workspace && user.role === 'owner') {
            const wsDoc = await Workspace.findOne({ ownerId: user._id });
            if (wsDoc) {
                const wsObj = wsDoc.toObject ? wsDoc.toObject() : wsDoc;
                workspace = {
                    ...wsObj,
                    role: 'owner',
                    category: 'Operations',
                    permissions: ['*']
                };
            }
        }
        if (!workspace && user.role === 'owner') {
            const slug = `${user.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}-workspace-${Date.now().toString().slice(-4)}`;
            const newWs = await Workspace.create({
                name: `${user.name}'s Workspace`,
                slug,
                ownerId: user._id
            });
            await Membership.create({
                workspaceId: newWs._id,
                userId: user._id,
                role: 'owner',
                category: 'Operations',
                permissions: ['*'],
                membershipStatus: 'active'
            });
            workspace = {
                ...newWs.toObject(),
                role: 'owner',
                category: 'Operations',
                permissions: ['*']
            };
        }

        // Check if employee has an approved request missing a membership, a pending join request, or revoked membership
        let pendingJoinRequest = null;
        let hasRevokedMembership = false;

        if (!workspace) {
            const revoked = await Membership.findOne({ userId: user._id, membershipStatus: 'revoked' });
            if (revoked) {
                hasRevokedMembership = true;
            } else if (user.role !== 'owner') {
                const approvedReq = await JoinRequest.findOne({ userId: user._id, status: 'approved' })
                    .sort({ reviewedAt: -1, createdAt: -1 });
                if (approvedReq?.workspaceId) {
                    const wsDoc = await Workspace.findById(approvedReq.workspaceId);
                    if (wsDoc) {
                        const restoredCategory = approvedReq.assignedCategory || approvedReq.requestedCategory || 'Sales';
                        const restoredPerms = Array.isArray(approvedReq.assignedPermissions) ? approvedReq.assignedPermissions : [];
                        const restoredRole = approvedReq.assignedRole === 'manager' ? 'manager' : 'employee';
                        await Membership.findOneAndUpdate(
                            { workspaceId: wsDoc._id, userId: user._id },
                            {
                                workspaceId: wsDoc._id,
                                userId: user._id,
                                role: restoredRole,
                                category: restoredCategory,
                                permissions: restoredPerms,
                                membershipStatus: 'active'
                            },
                            { upsert: true, new: true }
                        );
                        const wsObj = wsDoc.toObject ? wsDoc.toObject() : wsDoc;
                        workspace = {
                            ...wsObj,
                            role: restoredRole,
                            category: restoredCategory,
                            permissions: restoredPerms
                        };
                    }
                }
            }

            if (!workspace) {
                const pendingReq = await JoinRequest.findOne({ userId: user._id, status: 'pending' })
                    .populate('workspaceId')
                    .sort({ createdAt: -1 });
                if (pendingReq) {
                    pendingJoinRequest = {
                        id: pendingReq._id,
                        workspaceId: pendingReq.workspaceId?._id,
                        workspaceName: pendingReq.workspaceId?.name || 'Company',
                        requestedCategory: pendingReq.requestedCategory || 'Sales',
                        createdAt: pendingReq.createdAt
                    };
                }
            }
        }

        return {
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                phone: user.phone || '',
                role: user.role,
                dutyStatus: user.dutyStatus || 'on_duty',
                department: workspace?.category || '',
                organizationId: workspace?._id || null,
                organization: workspace ? {
                    _id: workspace._id,
                    name: workspace.name,
                    slug: workspace.slug
                } : null
            },
            workspace,
            workspaces: workspace ? [workspace] : [],
            pendingJoinRequest,
            hasRevokedMembership
        };
    },

    getMe: async(userId) => {
        const user = await authRepository.findUserById(userId);
        if (!user) {
            throw new AppError('User not found', 404);
        }

        let memberships = await Membership.find({ userId: user._id, membershipStatus: 'active' }).populate('workspaceId');
        let workspaces = memberships
            .filter((m) => m.workspaceId != null)
            .map((m) => {
                const wsObj = m.workspaceId.toObject ? m.workspaceId.toObject() : m.workspaceId;
                return {
                    ...wsObj,
                    role: m.role || user.role,
                    category: m.category || 'General',
                    permissions: m.permissions || []
                };
            });

        if (workspaces.length === 0 && user.role === 'owner') {
            let existingWs = await Workspace.findOne({ ownerId: user._id });
            if (!existingWs) {
                const slug = `${user.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}-workspace-${Date.now().toString().slice(-4)}`;
                existingWs = await Workspace.create({
                    name: `${user.name}'s Workspace`,
                    slug,
                    ownerId: user._id
                });
            }
            await Membership.findOneAndUpdate(
                { userId: user._id, workspaceId: existingWs._id },
                { userId: user._id, workspaceId: existingWs._id, role: 'owner', category: 'Operations', permissions: ['*'], membershipStatus: 'active' },
                { upsert: true, new: true }
            );
            workspaces = [{
                ...existingWs.toObject(),
                role: 'owner',
                category: 'Operations',
                permissions: ['*']
            }];
        }

        let pendingJoinRequest = null;
        let hasRevokedMembership = false;
        if (workspaces.length === 0) {
            const revoked = await Membership.findOne({ userId: user._id, membershipStatus: 'revoked' });
            if (revoked) {
                hasRevokedMembership = true;
            } else if (user.role !== 'owner') {
                const approvedReq = await JoinRequest.findOne({ userId: user._id, status: 'approved' })
                    .sort({ reviewedAt: -1, createdAt: -1 });
                if (approvedReq?.workspaceId) {
                    const wsDoc = await Workspace.findById(approvedReq.workspaceId);
                    if (wsDoc) {
                        const restoredCategory = approvedReq.assignedCategory || approvedReq.requestedCategory || 'Sales';
                        const restoredPerms = Array.isArray(approvedReq.assignedPermissions) ? approvedReq.assignedPermissions : [];
                        const restoredRole = approvedReq.assignedRole === 'manager' ? 'manager' : 'employee';
                        await Membership.findOneAndUpdate(
                            { workspaceId: wsDoc._id, userId: user._id },
                            {
                                workspaceId: wsDoc._id,
                                userId: user._id,
                                role: restoredRole,
                                category: restoredCategory,
                                permissions: restoredPerms,
                                membershipStatus: 'active'
                            },
                            { upsert: true, new: true }
                        );
                        const wsObj = wsDoc.toObject ? wsDoc.toObject() : wsDoc;
                        workspaces = [{
                            ...wsObj,
                            role: restoredRole,
                            category: restoredCategory,
                            permissions: restoredPerms
                        }];
                    }
                }
            }
            if (workspaces.length === 0) {
                const pendingReq = await JoinRequest.findOne({ userId: user._id, status: 'pending' })
                    .populate('workspaceId')
                    .sort({ createdAt: -1 });
                if (pendingReq) {
                    pendingJoinRequest = {
                        id: pendingReq._id,
                        workspaceId: pendingReq.workspaceId?._id,
                        workspaceName: pendingReq.workspaceId?.name || 'Company',
                        requestedCategory: pendingReq.requestedCategory || 'Sales',
                        createdAt: pendingReq.createdAt
                    };
                }
            }
        }

        const primaryWs = workspaces[0] || null;
        return {
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                dutyStatus: user.dutyStatus || 'on_duty',
                department: primaryWs?.category || '',
                organizationId: primaryWs?._id || null,
                organization: primaryWs ? {
                    _id: primaryWs._id,
                    name: primaryWs.name,
                    slug: primaryWs.slug
                } : null,
                preferences: user.preferences
            },
            workspaces,
            pendingJoinRequest,
            hasRevokedMembership
        };
    }
};
