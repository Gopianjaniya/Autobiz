import mongoose from 'mongoose';
import { AppError } from '../../utils/AppError.js';
import { User } from '../users/user.model.js';
import { Membership } from '../workspaces/membership.model.js';
import { Workspace } from '../workspaces/workspace.model.js';
import { Enquiry } from '../enquiries/enquiry.model.js';
import { Task } from '../tasks/task.model.js';

const assertOwner = async (workspaceId, currentUserId) => {
    const ws = await Workspace.findById(workspaceId);
    if (!ws) throw new AppError('Workspace not found', 404);
    const isWsOwner = ws.ownerId && ws.ownerId.toString() === currentUserId.toString();
    const membership = await Membership.findOne({ workspaceId, userId: currentUserId, membershipStatus: 'active' });
    // A revoked/suspended membership blocks the ownerId fallback as well — a revoked
    // workspace owner must not be able to manage team access.
    const blocked = !membership && isWsOwner
        ? await Membership.findOne({
              workspaceId,
              userId: currentUserId,
              membershipStatus: { $in: ['revoked', 'suspended'] }
          })
        : null;
    const role = membership?.role || (isWsOwner && !blocked ? 'owner' : null);
    if (role !== 'owner' && role !== 'admin') {
        throw new AppError('Forbidden: Only the workspace Owner can manage team access', 403);
    }
    return ws;
};

export const teamService = {
    list: async (workspaceId, currentUserId) => {
        await assertOwner(workspaceId, currentUserId);
        const memberships = await Membership.find({ workspaceId })
            .populate('userId', '_id name email phone status role dutyStatus')
            .sort({ createdAt: -1 });
        const ws = await Workspace.findById(workspaceId);
        const out = [];
        for (const m of memberships) {
            if (!m.userId) continue;
            const u = m.userId;
            // Normalize system role: employees never carry department names as role
            if (m.role !== 'owner' && m.role !== 'manager' && m.role !== 'employee') {
                m.role = 'employee';
                await m.save();
            }
            // Auto-correct legacy user role too
            if (u.role !== 'owner' && u.role !== 'manager' && u.role !== 'employee') {
                await User.findByIdAndUpdate(u._id, { $set: { role: 'employee' } });
            }
            if (m.role === 'owner') continue; // never show workspace owner as staff
            if (u.status === 'pending') continue; // pending requests live in the pending section
            out.push({
                _id: m._id,
                userId: u._id,
                name: u.name,
                email: u.email,
                phone: u.phone || '',
                department: m.category || 'General',
                role: m.role, // 'employee' | 'manager'
                status: u.status || 'active',
                dutyStatus: u.dutyStatus || 'on_duty',
                membershipStatus: m.membershipStatus
            });
        }
        return out;
    },

    deactivate: async (memberId, workspaceId, currentUserId, { unassign = true } = {}) => {
        await assertOwner(workspaceId, currentUserId);
        if (!mongoose.Types.ObjectId.isValid(memberId)) {
            throw new AppError('Member not found', 404);
        }
        const membership = await Membership.findOne({ _id: memberId, workspaceId });
        if (!membership) throw new AppError('Member not found in this workspace', 404);
        const ws = await Workspace.findById(workspaceId);
        if (ws.ownerId && membership.userId.toString() === ws.ownerId.toString()) {
            throw new AppError('Cannot deactivate the workspace Owner', 400);
        }

        // Workspace-scoped deactivation: set Membership.membershipStatus = 'revoked'.
        // Do NOT flip the global User account to inactive — they may belong to other workspaces.
        membership.membershipStatus = 'revoked';
        await membership.save();

        let unassignedEnquiries = 0;
        let unassignedTasks = 0;
        if (unassign) {
            const e = await Enquiry.updateMany(
                { workspaceId, assignedTo: membership.userId, status: { $in: ['new', 'in_progress', 'reopened'] } },
                { $set: { assignedTo: null } }
            );
            unassignedEnquiries = e.modifiedCount || 0;
            const t = await Task.updateMany(
                { workspaceId, assignedTo: membership.userId, status: { $nin: ['resolved', 'closed', 'completed'] } },
                { $set: { assignedTo: null } }
            );
            unassignedTasks = t.modifiedCount || 0;
        }
        return { success: true, unassignedEnquiries, unassignedTasks };
    },

    reactivate: async (memberId, workspaceId, currentUserId, { department } = {}) => {
        await assertOwner(workspaceId, currentUserId);
        if (!mongoose.Types.ObjectId.isValid(memberId)) {
            throw new AppError('Member not found', 404);
        }
        const membership = await Membership.findOne({ _id: memberId, workspaceId });
        if (!membership) throw new AppError('Member not found in this workspace', 404);

        const allowed = ['Sales', 'Support', 'Delivery', 'General'];
        const category = allowed.includes(department) ? department : membership.category || 'General';
        const role = membership.role === 'manager' ? 'manager' : 'employee';

        // Reactivation is workspace-scoped only; never globally re-enable a user account
        membership.membershipStatus = 'active';
        membership.category = category;
        membership.role = role;
        await membership.save();

        return { success: true, department: category, role };
    }
};
