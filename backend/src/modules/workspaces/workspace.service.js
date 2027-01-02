import mongoose from 'mongoose';
import { Workspace } from './workspace.model.js';
import { Membership } from './membership.model.js';
import { JoinRequest } from './joinRequest.model.js';
import { User } from '../users/user.model.js';
import { getDefaultPermissionsForCategory } from '../invitations/invitation.service.js';
import { AppError } from '../../utils/AppError.js';
import { normalizePhoneForStorage } from '../../utils/phoneUtils.js';

// Strip sensitive credential material from workspace docs before returning to clients.
export const sanitizeWorkspaceForClient = (ws) => {
    if (!ws) return ws;
    const wsObj = typeof ws.toObject === 'function' ? ws.toObject() : { ...ws };
    const out = { ...wsObj };
    if (out.autoStorySettings?.metaCredentials) {
        const { encryptedPageAccessToken, ...safeCreds } = out.autoStorySettings.metaCredentials;
        out.autoStorySettings = {
            ...out.autoStorySettings,
            metaCredentials: {
                ...safeCreds,
                hasToken: Boolean(encryptedPageAccessToken)
            }
        };
    }
    return out;
};

// Resolve the membership used to authorize join-request management.
// An active owner/admin membership wins. Otherwise, a workspace owner without any
// membership row is allowed — EXCEPT when an explicit revoked/suspended membership
// exists (revocation must never be bypassed via Workspace.ownerId).
const resolveJoinManagerMembership = async(workspaceId, currentUserId) => {
    const active = await Membership.findOne({ workspaceId, userId: currentUserId, membershipStatus: 'active' });
    if (active) return active;
    const ws = await Workspace.findById(workspaceId);
    if (!ws || !ws.ownerId || ws.ownerId.toString() !== currentUserId.toString()) return null;
    const blocked = await Membership.findOne({
        workspaceId,
        userId: currentUserId,
        membershipStatus: { $in: ['revoked', 'suspended'] }
    });
    return blocked ? null : { role: 'owner' };
};

export const workspaceService = {
    create: async(userId, data) => {
        const slug = `${data.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${Date.now().toString().slice(-4)}`;
        const workspace = await Workspace.create({
            name: data.name,
            slug,
            ownerId: userId
        });

        await Membership.create({
            workspaceId: workspace._id,
            userId,
            role: 'owner',
            category: 'Operations',
            permissions: ['*'],
            membershipStatus: 'active'
        });

        return workspace;
    },

    getAllForUser: async(userId) => {
        let memberships = await Membership.find({ userId, membershipStatus: 'active' }).populate('workspaceId');
        let validMemberships = memberships.filter((m) => m.workspaceId != null);

        // Self-heal: If user is owner of workspaces but membership was missing.
        // IMPORTANT: never resurrect a REVOKED membership (a revoked owner must stay denied).
        const ownedWorkspaces = await Workspace.find({ ownerId: userId });
        for (const ow of ownedWorkspaces) {
            const hasAnyMembership = validMemberships.some(
                (m) => (m.workspaceId._id || m.workspaceId).toString() === ow._id.toString()
            );
            if (!hasAnyMembership) {
                const revoked = await Membership.findOne({
                    workspaceId: ow._id,
                    userId,
                    membershipStatus: 'revoked'
                });
                if (revoked) continue;
                await Membership.create({
                    workspaceId: ow._id,
                    userId,
                    role: 'owner',
                    category: 'Operations',
                    permissions: ['*'],
                    membershipStatus: 'active'
                });
                validMemberships.push({
                    workspaceId: ow,
                    role: 'owner',
                    category: 'Operations',
                    permissions: ['*']
                });
            }
        }

        return validMemberships.map((m) => {
            const ws = typeof m.workspaceId.toObject === 'function' ? m.workspaceId.toObject() : m.workspaceId;
            return {
                ...sanitizeWorkspaceForClient(ws),
                role: m.role || 'member',
                category: m.category || 'Operations',
                permissions: m.permissions || ['*']
            };
        });
    },

    getById: async(workspaceId, userId) => {
        if (!mongoose.Types.ObjectId.isValid(workspaceId)) {
            throw new AppError('Workspace not found', 404);
        }

        const membership = await Membership.findOne({ workspaceId, userId, membershipStatus: 'active' });
        if (!membership) {
            throw new AppError('Forbidden: You do not have access to this workspace', 403);
        }

        const ws = await Workspace.findById(workspaceId);
        if (!ws) throw new AppError('Workspace not found', 404);
        return sanitizeWorkspaceForClient(ws);
    },

    update: async(workspaceId, userId, data) => {
        if (!mongoose.Types.ObjectId.isValid(workspaceId)) {
            throw new AppError('Workspace not found', 404);
        }

        const membership = await Membership.findOne({ workspaceId, userId, membershipStatus: 'active' });
        if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
            throw new AppError('Forbidden: Only workspace owners and admins can update workspace settings', 403);
        }

        const { _id, ownerId, plan: _plan, createdAt, updatedAt, ...allowedData } = data;

        // Normalize the business WhatsApp number ('+91 87709 15122' -> '+918770915122')
        if (allowedData.storeSettings?.whatsappNumber) {
            allowedData.storeSettings.whatsappNumber = normalizePhoneForStorage(
                allowedData.storeSettings.whatsappNumber
            );
        }

        const updated = await Workspace.findByIdAndUpdate(workspaceId, { $set: allowedData }, { new: true, runValidators: true });
        if (!updated) throw new AppError('Workspace not found', 404);
        return sanitizeWorkspaceForClient(updated);
    },

    getMembers: async(workspaceId, userId) => {
        if (!mongoose.Types.ObjectId.isValid(workspaceId)) {
            throw new AppError('Workspace not found', 404);
        }

        const membership = await Membership.findOne({ workspaceId, userId, membershipStatus: 'active' });
        if (!membership) {
            throw new AppError('Forbidden: Access denied to this workspace', 403);
        }

        const memberships = await Membership.find({ workspaceId }).populate('userId', '_id name email phone role');
        return memberships
            .filter((m) => m.userId != null)
            .map((m) => ({
                _id: m.userId._id,
                name: m.userId.name || m.userId.email.split('@')[0],
                email: m.userId.email,
                phone: m.userId.phone || '',
                department: m.category || 'General',
                role: m.role,
                status: m.membershipStatus || 'active'
            }));
    },

    getPublicBySlugOrId: async(slugOrId) => {
        let ws = null;
        if (mongoose.Types.ObjectId.isValid(slugOrId)) {
            ws = await Workspace.findById(slugOrId).populate('ownerId', 'name email');
        }
        if (!ws) {
            ws = await Workspace.findOne({ slug: String(slugOrId).toLowerCase().trim() }).populate('ownerId', 'name email');
        }
        if (!ws) {
            throw new AppError('Company / Workspace not found', 404);
        }
        return {
            _id: ws._id,
            name: ws.name,
            slug: ws.slug,
            plan: ws.plan,
            ownerName: ws.ownerId?.name || 'Company Owner'
        };
    },

    submitJoinRequest: async(userId, slugOrId, { requestedCategory = 'Sales', note = '', phone = '', isInviteSignup = false } = {}) => {
        let ws = null;
        if (mongoose.Types.ObjectId.isValid(slugOrId)) {
            ws = await Workspace.findById(slugOrId);
        }
        if (!ws) {
            ws = await Workspace.findOne({ slug: String(slugOrId).toLowerCase().trim() });
        }
        if (!ws) throw new AppError('Workspace not found', 404);

        const user = await User.findById(userId);
        if (!user) throw new AppError('User not found', 404);

        if (phone && !user.phone) {
            user.phone = phone;
            await user.save();
        }

        // Check if user is already an active member
        const existingMembership = await Membership.findOne({ workspaceId: ws._id, userId });
        if (existingMembership && existingMembership.membershipStatus !== 'revoked') {
            throw new AppError('You are already an active member of this organization', 409);
        }

        // Every signup via QR / invite link creates a PENDING join request.
        // Membership is activated ONLY when the Owner approves the request.
        // Check if pending request exists
        let joinReq = await JoinRequest.findOne({ workspaceId: ws._id, userId, status: 'pending' });
        if (joinReq) {
            joinReq.requestedCategory = requestedCategory;
            joinReq.note = note ? note.trim() : joinReq.note;
            if (phone) joinReq.phone = phone;
            await joinReq.save();
            return {
                request: joinReq,
                isNew: false,
                message: 'Existing join request updated and is awaiting owner approval.'
            };
        }

        // A pending join request is tracked via the JoinRequest record for this workspace only.
        // Do NOT mark the user's account pending/inactive — that would lock them out of every
        // other workspace they belong to.
        await User.findByIdAndUpdate(userId, { $set: { status: 'active', isActive: true } });

        joinReq = await JoinRequest.create({
            workspaceId: ws._id,
            userId,
            name: user.name || user.email.split('@')[0],
            email: user.email,
            phone: phone || user.phone || '',
            requestedCategory,
            note: note ? note.trim() : '',
            status: 'pending'
        });

        return {
            request: joinReq,
            isNew: true,
            message: 'Join request submitted successfully. Awaiting owner approval.'
        };
    },

    getMyJoinRequest: async(userId, slugOrId) => {
        let ws = null;
        if (mongoose.Types.ObjectId.isValid(slugOrId)) {
            ws = await Workspace.findById(slugOrId);
        }
        if (!ws) {
            ws = await Workspace.findOne({ slug: String(slugOrId).toLowerCase().trim() });
        }
        if (!ws) throw new AppError('Workspace not found', 404);

        const membership = await Membership.findOne({ workspaceId: ws._id, userId });
        const request = await JoinRequest.findOne({ workspaceId: ws._id, userId }).sort({ createdAt: -1 });

        return {
            isMember: !!(membership && membership.membershipStatus !== 'revoked'),
            role: membership?.role || null,
            category: membership?.category || null,
            request
        };
    },

    listJoinRequests: async(workspaceId, currentUserId) => {
        const membership = await resolveJoinManagerMembership(workspaceId, currentUserId);
        if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
            throw new AppError('Forbidden: Only owners and admins can manage join requests', 403);
        }

        return await JoinRequest.find({ workspaceId })
            .populate('userId', 'name email avatar')
            .sort({ createdAt: -1 });
    },

    approveJoinRequest: async(workspaceId, requestId, currentUserId, { role, category, permissions } = {}) => {
        const membership = await resolveJoinManagerMembership(workspaceId, currentUserId);
        if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
            throw new AppError('Forbidden: Only owners and admins can approve join requests', 403);
        }

        const joinReq = await JoinRequest.findOne({ _id: requestId, workspaceId });
        if (!joinReq) throw new AppError('Join request not found', 404);
        if (joinReq.status === 'approved') {
            throw new AppError('Join request is already approved', 400);
        }
        if (joinReq.status !== 'pending') {
            throw new AppError(`Join request is ${joinReq.status} and can no longer be approved`, 409);
        }

        const assignedCategory = category || joinReq.requestedCategory || 'Sales';
        // System role is always 'employee' — department is stored separately in category.
        const assignedRole = 'employee';
        const assignedPermissions = (permissions && Array.isArray(permissions) && permissions.length > 0)
            ? permissions
            : getDefaultPermissionsForCategory(assignedCategory, assignedRole);

        // Update or create Membership
        let userMembership = await Membership.findOne({ workspaceId, userId: joinReq.userId });
        if (!userMembership) {
            userMembership = await Membership.create({
                workspaceId,
                userId: joinReq.userId,
                role: assignedRole,
                category: assignedCategory,
                permissions: assignedPermissions,
                membershipStatus: 'active'
            });
        } else {
            userMembership.role = assignedRole;
            userMembership.category = assignedCategory;
            userMembership.permissions = assignedPermissions;
            userMembership.membershipStatus = 'active';
            await userMembership.save();
        }

        joinReq.status = 'approved';
        joinReq.assignedRole = assignedRole;
        joinReq.assignedCategory = assignedCategory;
        joinReq.assignedPermissions = assignedPermissions;
        joinReq.reviewedBy = currentUserId;
        joinReq.reviewedAt = new Date();
        await joinReq.save();

        // Membership itself activates workspace access for the approved applicant.
        // The global User account is not locked or role-overwritten by a single workspace.

        return {
            request: joinReq,
            membership: userMembership
        };
    },

    rejectJoinRequest: async(workspaceId, requestId, currentUserId, { reason = '' } = {}) => {
        const membership = await resolveJoinManagerMembership(workspaceId, currentUserId);
        if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
            throw new AppError('Forbidden: Only owners and admins can reject join requests', 403);
        }

        const joinReq = await JoinRequest.findOne({ _id: requestId, workspaceId });
        if (!joinReq) throw new AppError('Join request not found', 404);
        if (joinReq.status === 'approved') {
            throw new AppError('Join request is already approved and can no longer be rejected', 409);
        }
        if (joinReq.status === 'rejected') {
            throw new AppError('Join request has already been rejected', 400);
        }

        joinReq.status = 'rejected';
        joinReq.rejectionReason = reason ? reason.trim() : 'Declined by organization owner';
        joinReq.reviewedBy = currentUserId;
        joinReq.reviewedAt = new Date();
        await joinReq.save();

        // Block login only for the rejected workspace via the JoinRequest status; the user's
        // account stays usable for any other workspace.

        return { request: joinReq };
    }
};
