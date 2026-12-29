import { asyncHandler } from '../../utils/asyncHandler.js';
import { autoStoryService } from './autoStory.service.js';

export const autoStoryController = {
    getSettings: asyncHandler(async (req, res) => {
        const settings = await autoStoryService.getSettings(req.workspaceId);
        res.status(200).json({ status: 'success', data: { settings } });
    }),

    updateSettings: asyncHandler(async (req, res) => {
        const settings = await autoStoryService.updateSettings(req.workspaceId, req.body);
        res.status(200).json({ status: 'success', data: { settings } });
    }),

    saveMetaCredentials: asyncHandler(async (req, res) => {
        const result = await autoStoryService.saveMetaCredentials(req.workspaceId, req.body);
        res.status(200).json({ status: 'success', data: result });
    }),

    testConnection: asyncHandler(async (req, res) => {
        const test = await autoStoryService.testMetaConnection(req.workspaceId);
        res.status(200).json({ status: 'success', data: { test } });
    }),

    getRotationPreview: asyncHandler(async (req, res) => {
        const rotation = await autoStoryService.getRotationPreview(req.workspaceId);
        res.status(200).json({ status: 'success', data: { rotation } });
    }),

    postStoryNow: asyncHandler(async (req, res) => {
        const result = await autoStoryService.postStoryNow(req.workspaceId, req.body?.productId || null);
        res.status(200).json({ status: 'success', data: result });
    }),

    getLogs: asyncHandler(async (req, res) => {
        const logs = await autoStoryService.getLogs(req.workspaceId, req.query);
        res.status(200).json({ status: 'success', data: { logs } });
    })
};
