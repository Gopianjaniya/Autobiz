import { asyncHandler } from '../../utils/asyncHandler.js';
import { integrationService } from './integration.service.js';

export const integrationController = {
    create: asyncHandler(async(req, res) => {
        const integration = await integrationService.create(req.workspaceId, req.body);
        res.status(201).json({ status: 'success', data: { integration } });
    }),

    getAll: asyncHandler(async(req, res) => {
        const integrations = await integrationService.listByWorkspace(req.workspaceId);
        res.status(200).json({ status: 'success', data: { integrations } });
    })
};