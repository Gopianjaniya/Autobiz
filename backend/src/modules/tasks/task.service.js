import mongoose from 'mongoose';
import { Task } from './task.model.js';
import { Enquiry } from '../enquiries/enquiry.model.js';
import { Membership } from '../workspaces/membership.model.js';
import { AppError } from '../../utils/AppError.js';

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const resolveRoleScope = ({ userRole, globalRole, userDepartment }) => {
    const normalizedWs = String(userRole || '').toLowerCase();
    const normalizedGlobal = String(globalRole || '').toLowerCase();
    const isOwnerOrAdmin =
        ['owner', 'admin', 'manager'].includes(normalizedWs) ||
        ['owner', 'admin'].includes(normalizedGlobal);
    const effectiveDept = String(
        userDepartment ||
        (['sales', 'support', 'delivery'].includes(normalizedWs) ? normalizedWs : '')
    ).trim();
    const isEmployee = !isOwnerOrAdmin && (
        normalizedGlobal === 'employee' ||
        normalizedWs === 'employee' ||
        normalizedGlobal === 'member' ||
        normalizedWs === 'member' ||
        ['sales', 'support', 'delivery'].includes(normalizedWs)
    );
    return { isOwnerOrAdmin, isEmployee, effectiveDept };
};

export const taskService = {
    create: async(workspaceId, data) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }
        const payload = { ...data, workspaceId };
        if (!payload.assignedTo) {
            delete payload.assignedTo;
        } else if (mongoose.Types.ObjectId.isValid(payload.assignedTo)) {
            const isMember = await Membership.exists({
                workspaceId: new mongoose.Types.ObjectId(workspaceId),
                userId: new mongoose.Types.ObjectId(payload.assignedTo),
                membershipStatus: 'active'
            });
            if (!isMember) {
                throw new AppError('Assigned user is not an active member of this workspace', 400);
            }
        } else {
            throw new AppError('Invalid assigned user ID', 400);
        }
        const created = await Task.create(payload);
        return await created.populate('assignedTo', '_id name email role');
    },

    listByWorkspace: async(workspaceId, userId = null, userRole = null, globalRole = null, userDepartment = null) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }
        const filter = { workspaceId: new mongoose.Types.ObjectId(workspaceId) };
        const { isOwnerOrAdmin, isEmployee, effectiveDept } = resolveRoleScope({
            userRole,
            globalRole,
            userDepartment
        });

        // Owner/Admin sees ALL workspace tasks; employees strictly see their Department OR assigned tasks.
        if (!isOwnerOrAdmin && isEmployee) {
            const scopeOr = [];
            if (userId && mongoose.Types.ObjectId.isValid(String(userId))) {
                scopeOr.push({ assignedTo: new mongoose.Types.ObjectId(String(userId)) });
            }
            if (effectiveDept) {
                scopeOr.push({ department: new RegExp(`^${escapeRegex(effectiveDept)}$`, 'i') });
            }
            if (scopeOr.length > 0) {
                filter.$or = scopeOr;
            } else {
                return [];
            }
        }
        return await Task.find(filter).populate('assignedTo', '_id name email role').sort({ createdAt: -1 });
    },

    getById: async(id, workspaceId) => {
        if (!mongoose.Types.ObjectId.isValid(id)) {
            throw new AppError('Task not found', 404);
        }
        const task = await Task.findOne({ _id: id, workspaceId }).populate('assignedTo', '_id name email role');
        if (!task) {
            throw new AppError('Task not found', 404);
        }
        return task;
    },

    update: async(id, workspaceId, data) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }
        if (!mongoose.Types.ObjectId.isValid(id)) {
            throw new AppError('Task not found', 404);
        }

        const { _id, workspaceId: _ws, createdAt, updatedAt, ...allowedData } = data;

        if (allowedData.status) {
            const st = String(allowedData.status).toLowerCase();
            if (['done', 'completed', 'delivered', 'resolved'].includes(st)) {
                allowedData.completedAt = new Date();
            } else {
                allowedData.completedAt = null;
            }
        }

        if ('assignedTo' in allowedData) {
            if (!allowedData.assignedTo) {
                allowedData.assignedTo = null;
            } else {
                if (!mongoose.Types.ObjectId.isValid(allowedData.assignedTo)) {
                    throw new AppError('Invalid assigned user ID', 400);
                }
                const isMember = await Membership.exists({
                    workspaceId: new mongoose.Types.ObjectId(workspaceId),
                    userId: new mongoose.Types.ObjectId(allowedData.assignedTo),
                    membershipStatus: 'active'
                });
                if (!isMember) {
                    throw new AppError('Assigned user is not an active member of this workspace', 400);
                }
                allowedData.assignedTo = new mongoose.Types.ObjectId(allowedData.assignedTo);
            }
        }

        const updated = await Task.findOneAndUpdate(
            { _id: id, workspaceId },
            { $set: allowedData },
            { new: true, runValidators: true }
        ).populate('assignedTo', '_id name email role');

        if (!updated) {
            throw new AppError('Task not found', 404);
        }

        if (allowedData.status) {
            const st = String(allowedData.status).toLowerCase();
            const isDone = ['done', 'completed', 'delivered', 'resolved'].includes(st);
            const mappedEnquiryStatus =
                st === 'in_progress' || st === 'review'
                    ? 'in_progress'
                    : isDone
                        ? 'resolved'
                        : 'new';
            await Enquiry.updateMany(
                { workspaceId, taskId: updated._id },
                {
                    $set: {
                        status: mappedEnquiryStatus,
                        resolvedAt: isDone ? new Date() : null,
                        closedAt: null
                    }
                }
            ).catch(() => {});
        }

        return updated;
    },

    delete: async(id, workspaceId) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }
        if (!mongoose.Types.ObjectId.isValid(id)) {
            throw new AppError('Task not found', 404);
        }

        const deleted = await Task.findOneAndDelete({ _id: id, workspaceId });
        if (!deleted) {
            throw new AppError('Task not found', 404);
        }
        return true;
    }
};
