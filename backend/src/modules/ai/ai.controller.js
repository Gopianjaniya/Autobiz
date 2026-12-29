import { asyncHandler } from '../../utils/asyncHandler.js';
import { aiService } from './ai.service.js';

export const aiController = {
    chat: asyncHandler(async(req, res) => {
        const { prompt, model, context } = req.body;
        const result = await aiService.chat(prompt, model, context, {
            workspaceId: req.workspaceId,
            userId: req.user?._id || req.user?.id,
            userRole: req.workspaceRole,
            globalRole: req.user?.role,
            userDepartment: req.membership?.category
        });
        res.status(200).json({ status: 'success', data: result });
    }),

    suggest: asyncHandler(async(req, res) => {
        const { goal } = req.body;
        const result = await aiService.suggestNodes(goal, req.workspaceId);
        res.status(200).json({ status: 'success', data: result });
    })
};
