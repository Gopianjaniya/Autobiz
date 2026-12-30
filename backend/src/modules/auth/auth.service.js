import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { env } from '../../config/env.js';
import { hashPassword, comparePassword } from '../../security/password.js';
import { authRepository } from './auth.repository.js';
import { AppError } from '../../utils/AppError.js';
import { Workspace } from '../workspaces/workspace.model.js';
import { Membership } from '../workspaces/membership.model.js';
import { JoinRequest } from '../workspaces/joinRequest.model.js';
import { User } from '../users/user.model.js';
import { emailProvider } from '../../integrations/email.provider.js';

const RESET_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes

const hashResetToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');
const isValidResetToken = (token) => typeof token === 'string' && /^[a-f0-9]{16,256}$/i.test(token);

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

        const isValid = await comparePassword(password, user.password);
        if (!isValid) {
            throw new AppError('Invalid email or password', 401);
        }

        // Workspace access is scoped per-membership: do NOT block the whole account
        // because of one workspace's pending/revoked membership.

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
    },

    forgotPassword: async(email) => {
        const cleanEmail = String(email || '').toLowerCase().trim();
        const user = await User.findOne({ email: cleanEmail }).select('+password');

        // Always resolve the same way — never reveal whether the email exists
        if (user) {
            const rawToken = crypto.randomBytes(32).toString('hex');
            user.passwordResetToken = hashResetToken(rawToken);
            user.passwordResetExpires = new Date(Date.now() + RESET_TOKEN_TTL_MS);
            await user.save();

            const resetUrl = `${env.FRONTEND_URL}/reset-password?token=${encodeURIComponent(rawToken)}`;
            try {
                await emailProvider.sendEmail({
                    to: user.email,
                    subject: 'AutoBiz password reset',
                    text: `Reset your AutoBiz password using this link (valid 15 minutes, single use): ${resetUrl}`,
                    html: `<p>Use this link to reset your AutoBiz password. It is valid for 15 minutes and can be used once.</p><p><a href="${resetUrl}">Reset password</a></p>`
                });
            } catch (err) {
                // Do not leak provider errors to the caller
                console.error('Password reset email error:', err.message);
            }
        }

        return { message: 'If an account with that email exists, a password reset link has been sent.' };
    },

    resetPassword: async(token, password) => {
        if (!isValidResetToken(token)) {
            throw new AppError('Invalid or expired password reset token', 400);
        }
        if (!password || password.length < 6) {
            throw new AppError('Password must be at least 6 characters', 400);
        }

        const tokenHash = hashResetToken(token);
        const user = await User.findOne({
            passwordResetToken: tokenHash,
            passwordResetExpires: { $gt: new Date() }
        }).select('+password');

        if (!user) {
            throw new AppError('Invalid or expired password reset token', 400);
        }

        user.password = await hashPassword(password);
        // Single use: invalidate token immediately
        user.passwordResetToken = undefined;
        user.passwordResetExpires = undefined;
        await user.save();

        return { message: 'Password successfully reset. You can now login.' };
    }
};
