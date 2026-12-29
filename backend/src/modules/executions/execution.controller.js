import { asyncHandler } from '../../utils/asyncHandler.js';
import { executionService } from './execution.service.js';

export const executionController = {
    create: asyncHandler(async(req, res) => {
        const { workflowId, inputData } = req.body;
        const execution = await executionService.triggerExecution(
            req.workspaceId,
            workflowId,
            'manual',
            inputData || {}
        );
        res.status(202).json({ status: 'success', data: { execution } });
    }),

    getAll: asyncHandler(async(req, res) => {
        const executions = await executionService.listByWorkspace(req.workspaceId);
        res.status(200).json({ status: 'success', data: { executions } });
    }),

    getById: asyncHandler(async(req, res) => {
        const execution = await executionService.getById(req.params.id, req.workspaceId);
        res.status(200).json({ status: 'success', data: { execution } });
    })
};
