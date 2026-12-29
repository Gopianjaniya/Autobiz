import { asyncHandler } from '../../utils/asyncHandler.js';
import { taskService, resolveRoleScope } from './task.service.js';

export const taskController = {
    create: asyncHandler(async(req, res) => {
        const { isEmployee } = resolveRoleScope({
            userRole: req.workspaceRole,
            globalRole: req.user?.role,
            userDepartment: req.membership?.category
        });
        const payload = { ...req.body };
        if (isEmployee) {
            payload.department = req.membership?.category || 'General';
            payload.assignedTo = req.user._id.toString();
        }
        const task = await taskService.create(req.workspaceId, payload);
        res.status(201).json({ status: 'success', data: { task } });
    }),

    getAll: asyncHandler(async(req, res) => {
        const tasks = await taskService.listByWorkspace(
            req.workspaceId,
            req.user?._id,
            req.workspaceRole,
            req.user?.role,
            req.membership?.category
        );
        res.status(200).json({ status: 'success', data: { tasks } });
    }),

    update: asyncHandler(async(req, res) => {
        const { isEmployee, effectiveDept } = resolveRoleScope({
            userRole: req.workspaceRole,
            globalRole: req.user?.role,
            userDepartment: req.membership?.category
        });
        if (isEmployee) {
            const existing = await taskService.getById(req.params.id, req.workspaceId);
            const isAssigned = String(existing.assignedTo?._id || existing.assignedTo) === String(req.user._id);
            const isSameDept = effectiveDept && String(existing.department || '').toLowerCase() === effectiveDept.toLowerCase();
            if (!isAssigned && !isSameDept) {
                return res.status(403).json({ status: 'fail', message: 'You can only update tasks in your department or assigned to you' });
            }
            if (Object.keys(req.body || {}).some((k) => !['status', 'note', 'notes'].includes(k))) {
                return res.status(403).json({ status: 'fail', message: 'Employees may only change status or add notes' });
            }
        }
        const task = await taskService.update(req.params.id, req.workspaceId, req.body);
        res.status(200).json({ status: 'success', data: { task } });
    }),

    delete: asyncHandler(async(req, res) => {
        const { isEmployee } = resolveRoleScope({
            userRole: req.workspaceRole,
            globalRole: req.user?.role,
            userDepartment: req.membership?.category
        });
        if (isEmployee) {
            return res.status(403).json({ status: 'fail', message: 'Employees cannot delete tasks' });
        }
        await taskService.delete(req.params.id, req.workspaceId);
        res.status(204).send();
    })
};
