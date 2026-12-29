import { asyncHandler } from '../../utils/asyncHandler.js';
import { teamService } from './team.service.js';

export const teamController = {
    list: asyncHandler(async (req, res) => {
        const members = await teamService.list(req.workspaceId, req.user._id);
        res.status(200).json({ status: 'success', data: { members } });
    }),

    deactivate: asyncHandler(async (req, res) => {
        const result = await teamService.deactivate(req.params.memberId, req.workspaceId, req.user._id, req.body || {});
        res.status(200).json({ status: 'success', data: result });
    }),

    reactivate: asyncHandler(async (req, res) => {
        const result = await teamService.reactivate(req.params.memberId, req.workspaceId, req.user._id, req.body || {});
        res.status(200).json({ status: 'success', data: result });
    })
};
