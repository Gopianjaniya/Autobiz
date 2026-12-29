import { asyncHandler } from '../../utils/asyncHandler.js';
import { workflowService } from './workflow.service.js';

export const workflowController = {
    create: asyncHandler(async(req, res) => {
        const workflow = await workflowService.create(req.workspaceId, req.user._id, req.body);
        res.status(201).json({ status: 'success', data: { workflow } });
    }),

    getAll: asyncHandler(async(req, res) => {
        const workflows = await workflowService.listByWorkspace(req.workspaceId);
        res.status(200).json({ status: 'success', data: { workflows } });
    }),

    getById: asyncHandler(async(req, res) => {
        const workflow = await workflowService.getById(req.params.id, req.workspaceId);
        res.status(200).json({ status: 'success', data: { workflow } });
    }),

    update: asyncHandler(async(req, res) => {
        const workflow = await workflowService.update(req.params.id, req.workspaceId, req.body);
        res.status(200).json({ status: 'success', data: { workflow } });
    }),

    delete: asyncHandler(async(req, res) => {
        await workflowService.delete(req.params.id, req.workspaceId);
        res.status(204).send();
    })
};
