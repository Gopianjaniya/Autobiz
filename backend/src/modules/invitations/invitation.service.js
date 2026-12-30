import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { Invitation, hashInvitationToken, isValidInvitationToken } from './invitation.model.js';
import { Workspace } from '../workspaces/workspace.model.js';
import { Membership } from '../workspaces/membership.model.js';
import { User } from '../users/user.model.js';
import { emailProvider } from '../../integrations/email.provider.js';
import { AppError } from '../../utils/AppError.js';
import { env } from '../../config/env.js';
import { hashPassword } from '../../security/password.js';

// Default granular permissions by category
export const getDefaultPermissionsForCategory = (category, role) => {
    const cat = (category || 'Sales').toLowerCase();
    switch (cat) {
        case 'sales':
            return [
                'enquiries:view',
                'enquiries:update_status',
                'enquiries:contact',
                'tasks:view',
                'tasks:manage',
                'dashboard:sales_metrics'
            ];
        case 'support':
            return [
                'enquiries:view',
                'enquiries:update_status',
                'enquiries:contact',
                'tasks:view',
                'tasks:manage',
                'dashboard:support_metrics'
            ];
        case 'delivery':
            return [
                'enquiries:view',
                'enquiries:update_status',
                'tasks:view',
                'tasks:manage',
                'dashboard:delivery_metrics'
            ];
        default:
            return [
                'enquiries:view',
                'tasks:view',
                'tasks:manage'
            ];
    }
};

export const invitationService = {
    createInvitation: async({ workspaceId, email, name, category, role, permissions, invitedBy, actorRole, actorPermissions }) => {
        if (!workspaceId) throw new AppError('Workspace context is required', 400);
        if (!email) throw new AppError('Employee email is required', 400);

        // --- Role & permission authorization on the server ---
        const ALLOWED_INVITE_ROLES = ['admin', 'editor', 'viewer', 'member', 'sales', 'support', 'delivery', 'employee', 'manager'];
        const requestedRole = String(role || 'sales').toLowerCase();
        if (!ALLOWED_INVITE_ROLES.includes(requestedRole)) {
            throw new AppError(`Invalid role: '${role}' cannot be assigned via invitation`, 400);
        }

        const isOwnerActor = actorRole === 'owner';
        if (actorRole !== undefined && !isOwnerActor) {
            // Non-owners may never create owners/admins and may not exceed their own permissions
            if (['owner', 'admin'].includes(requestedRole)) {
                throw new AppError('Forbidden: Only the workspace owner can invite owner or admin roles', 403);
            }
        }

        if (actorPermissions !== undefined && !isOwnerActor) {
            const actorPerms = Array.isArray(actorPermissions) ? actorPermissions : [];
            if (!actorPerms.includes('*')) {
                const granted = Array.isArray(permissions) && permissions.length > 0
                    ? permissions
                    : getDefaultPermissionsForCategory(category || 'Sales', requestedRole);
                const excessive = granted.filter((p) => !actorPerms.includes(p));
                if (excessive.length > 0) {
                    throw new AppError(`Forbidden: Cannot grant permissions you do not hold (${excessive.join(', ')})`, 403);
                }
            }
        }

        const cleanEmail = email.toLowerCase().trim();
        const selectedCategory = category || 'Sales';
        const selectedRole = requestedRole;
        const grantedPermissions = permissions && Array.isArray(permissions) && permissions.length > 0
            ? permissions
            : getDefaultPermissionsForCategory(selectedCategory, selectedRole);

        const workspace = await Workspace.findById(workspaceId);
        if (!workspace) throw new AppError('Workspace not found', 404);

        // 1. Check if user is already an active member of this workspace
        const existingUser = await User.findOne({ email: cleanEmail });
        if (existingUser) {
            const existingMembership = await Membership.findOne({
                workspaceId,
                userId: existingUser._id
            });
            if (existingMembership) {
                throw new AppError('User is already a member of this organization', 409);
            }
        }

        // 2. Invalidate previous pending invitations for this email in this workspace
        await Invitation.updateMany(
            { workspaceId, email: cleanEmail, status: 'pending' },
            { status: 'revoked' }
        );

        // 3. Generate cryptographically secure random token (32 bytes hex)
        const rawToken = crypto.randomBytes(32).toString('hex');
        const tokenHash = hashInvitationToken(rawToken);
        const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000); // 48 hours

        const invitation = await Invitation.create({
            workspaceId,
            name: name ? name.trim() : '',
            email: cleanEmail,
            category: selectedCategory,
            department: selectedCategory,
            role: selectedRole,
            permissions: grantedPermissions,
            tokenHash,
            status: 'pending',
            invitedBy,
            expiresAt
        });

        // 4. Send invitation email
        try {
            await emailProvider.sendEmployeeInvitationEmail({
                to: cleanEmail,
                name: name ? name.trim() : '',
                companyName: workspace.name,
                category: selectedCategory,
                rawToken
            });
        } catch (emailErr) {
            // Log but don't fail invitation creation if email provider is in dev mode
            console.error('Email sending error:', emailErr.message);
        }

        const invitationLink = `${env.FRONTEND_URL}/employee/join?token=${encodeURIComponent(rawToken)}`;

        const invObj = invitation.toObject();
        delete invObj.tokenHash;

        return {
            ...invObj,
            token: rawToken,
            invitationLink
        };
    },

    validateInvitation: async(rawToken) => {
        if (typeof rawToken !== 'string' || !rawToken.trim()) {
            throw new AppError('Invitation token is required', 400);
        }
        if (!isValidInvitationToken(rawToken)) {
            throw new AppError('Invalid invitation link. Please request a new invite from the organization owner.', 404);
        }

        const hashed = hashInvitationToken(rawToken);
        const invitation = await Invitation.findOne(
            { tokenHash: hashed }
        )
        .populate('workspaceId', 'name slug logo')
        .populate('invitedBy', 'name email');

        if (!invitation) {
            throw new AppError('Invalid invitation link. Please request a new invite from the organization owner.', 404);
        }

        if (invitation.status === 'revoked') {
            throw new AppError('This invitation has been revoked by the organization owner.', 410);
        }

        if (invitation.status === 'accepted') {
            throw new AppError('This invitation has already been accepted. Please log in directly.', 409);
        }

        if (new Date() > invitation.expiresAt || invitation.status === 'expired') {
            invitation.status = 'expired';
            await invitation.save();
            throw new AppError('This invitation has expired (valid for 48 hours). Please ask the owner to resend.', 410);
        }

        return {
            valid: true,
            id: invitation._id,
            email: invitation.email,
            name: invitation.name,
            category: invitation.category || invitation.department || 'Sales',
            role: invitation.role,
            permissions: invitation.permissions || [],
            workspace: invitation.workspaceId,
            invitedBy: invitation.invitedBy,
            expiresAt: invitation.expiresAt
        };
    },

    acceptInvitation: async(rawToken, userId) => {
        if (typeof rawToken !== 'string' || !rawToken.trim()) {
            throw new AppError('Invitation token is required', 400);
        }
        if (!userId) throw new AppError('Authentication required to accept invitation', 401);
        if (!isValidInvitationToken(rawToken)) {
            throw new AppError('Invalid or expired invitation', 404);
        }

        const hashed = hashInvitationToken(rawToken);
        const invitation = await Invitation.findOne(
            { tokenHash: hashed }
        ).populate('workspaceId', 'name slug');

        if (!invitation) {
            throw new AppError('Invalid or expired invitation', 404);
        }

        if (invitation.status === 'accepted') {
            throw new AppError('This invitation has already been accepted', 409);
        }

        if (invitation.status === 'revoked') {
            throw new AppError('This invitation has been revoked', 410);
        }

        if (new Date() > invitation.expiresAt) {
            invitation.status = 'expired';
            await invitation.save();
            throw new AppError('Invitation has expired', 410);
        }

        // Verify that the logged-in user's email matches the invited email
        const user = await User.findById(userId);
        if (user && user.email) {
            if (user.email.toLowerCase() !== invitation.email.toLowerCase()) {
                throw new AppError(
                    `This invitation was sent to ${invitation.email}. You are currently logged in as ${user.email}. Please switch accounts.`,
                    403
                );
            }
        }

        // Create or update Membership with exact category and permissions
        let membership = await Membership.findOne({
            workspaceId: invitation.workspaceId._id,
            userId
        });

        if (!membership) {
            membership = await Membership.create({
                workspaceId: invitation.workspaceId._id,
                userId,
                role: invitation.role,
                category: invitation.category || 'Sales',
                permissions: invitation.permissions || [],
                membershipStatus: 'active'
            });
        } else {
            membership.role = invitation.role;
            membership.category = invitation.category || 'Sales';
            membership.permissions = invitation.permissions || [];
            membership.membershipStatus = 'active';
            await membership.save();
        }

        invitation.status = 'accepted';
        invitation.acceptedBy = userId;
        invitation.acceptedAt = new Date();
        await invitation.save();

        const wsObj = typeof invitation.workspaceId.toObject === 'function'
            ? invitation.workspaceId.toObject()
            : invitation.workspaceId;

        return {
            workspace: {
                ...wsObj,
                role: invitation.role,
                category: invitation.category || 'Sales',
                permissions: invitation.permissions || []
            },
            role: invitation.role,
            category: invitation.category || 'Sales'
        };
    },

    acceptAndRegister: async({ rawToken, name, password }) => {
        if (typeof rawToken !== 'string' || !rawToken.trim()) {
            throw new AppError('Invitation token is required', 400);
        }
        if (!name || !password) throw new AppError('Name and password are required', 400);
        if (!isValidInvitationToken(rawToken)) {
            throw new AppError('Invalid invitation token', 404);
        }

        const hashed = hashInvitationToken(rawToken);
        const invitation = await Invitation.findOne(
            { tokenHash: hashed }
        ).populate('workspaceId', 'name slug');

        if (!invitation) throw new AppError('Invalid invitation token', 404);
        if (invitation.status === 'accepted') throw new AppError('This invitation has already been accepted', 409);
        if (invitation.status === 'revoked') throw new AppError('This invitation has been revoked', 410);
        if (new Date() > invitation.expiresAt) {
            invitation.status = 'expired';
            await invitation.save();
            throw new AppError('Invitation has expired', 410);
        }

        // Check if user already exists
        let user = await User.findOne({ email: invitation.email });
        if (user) {
            throw new AppError('An account with this email already exists. Please log in to accept the invitation.', 409);
        }

        // Create new employee user (role: 'member')
        const hashedPassword = await hashPassword(password);
        user = await User.create({
            name: name.trim(),
            email: invitation.email,
            password: hashedPassword,
            role: 'member',
            isEmailVerified: true
        });

        // Create membership
        await Membership.create({
            workspaceId: invitation.workspaceId._id,
            userId: user._id,
            role: invitation.role,
            category: invitation.category || 'Sales',
            permissions: invitation.permissions || [],
            membershipStatus: 'active'
        });

        invitation.status = 'accepted';
        invitation.acceptedBy = user._id;
        invitation.acceptedAt = new Date();
        await invitation.save();

        const token = jwt.sign(
            { id: user._id, email: user.email, name: user.name, role: user.role },
            env.JWT_SECRET,
            { expiresIn: env.JWT_EXPIRES_IN }
        );

        const wsObj = typeof invitation.workspaceId.toObject === 'function'
            ? invitation.workspaceId.toObject()
            : invitation.workspaceId;

        const activeWorkspace = {
            ...wsObj,
            role: invitation.role,
            category: invitation.category || 'Sales',
            permissions: invitation.permissions || []
        };

        return {
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role
            },
            workspace: activeWorkspace,
            workspaces: [activeWorkspace]
        };
    },

    resendInvitation: async({ workspaceId, invitationId, requestedBy }) => {
        const invitation = await Invitation.findOne({ _id: invitationId, workspaceId });
        if (!invitation) throw new AppError('Invitation not found', 404);
        if (invitation.status === 'accepted') throw new AppError('Cannot resend an already accepted invitation', 400);

        const workspace = await Workspace.findById(workspaceId);
        const rawToken = crypto.randomBytes(32).toString('hex');
        const tokenHash = hashInvitationToken(rawToken);

        invitation.tokenHash = tokenHash;
        invitation.status = 'pending';
        invitation.expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
        invitation.invitedBy = requestedBy;
        await invitation.save();

        await emailProvider.sendEmployeeInvitationEmail({
            to: invitation.email,
            name: invitation.name,
            companyName: workspace.name,
            category: invitation.category,
            rawToken
        });

        const invitationLink = `${env.FRONTEND_URL}/employee/join?token=${encodeURIComponent(rawToken)}`;
        return {
            id: invitation._id,
            email: invitation.email,
            status: invitation.status,
            expiresAt: invitation.expiresAt,
            invitationLink,
            token: rawToken
        };
    },

    revokeInvitation: async({ workspaceId, invitationId }) => {
        const invitation = await Invitation.findOne({ _id: invitationId, workspaceId });
        if (!invitation) throw new AppError('Invitation not found', 404);
        if (invitation.status === 'accepted') throw new AppError('Cannot revoke an already accepted invitation', 400);

        invitation.status = 'revoked';
        await invitation.save();
        return { id: invitation._id, status: 'revoked' };
    },

    getInvitationLink: async({ workspaceId, invitationId }) => {
        const invitation = await Invitation.findOne({ _id: invitationId, workspaceId });
        if (!invitation) throw new AppError('Invitation not found', 404);
        if (invitation.status !== 'pending') {
            throw new AppError(`Cannot generate link for an invitation that is ${invitation.status}`, 400);
        }

        // Regenerate secure token to safely return raw link without storing in plain text
        const rawToken = crypto.randomBytes(32).toString('hex');
        invitation.tokenHash = hashInvitationToken(rawToken);
        invitation.expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
        await invitation.save();

        const invitationLink = `${env.FRONTEND_URL}/employee/join?token=${encodeURIComponent(rawToken)}`;
        return {
            id: invitation._id,
            invitationLink,
            rawToken
        };
    },

    listByWorkspace: async(workspaceId) => {
        if (!workspaceId) throw new AppError('Workspace context is required', 400);
        return await Invitation.find({ workspaceId })
            .select('-tokenHash')
            .populate('invitedBy', 'name email')
            .sort({ createdAt: -1 });
    }
};
