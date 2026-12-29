import { asyncHandler } from '../../utils/asyncHandler.js';
import { workspaceService } from './workspace.service.js';

export const workspaceController = {
    create: asyncHandler(async(req, res) => {
        const workspace = await workspaceService.create(req.user._id, req.body);
        res.status(201).json({ status: 'success', data: { workspace } });
    }),

    getAll: asyncHandler(async(req, res) => {
        const workspaces = await workspaceService.getAllForUser(req.user._id);
        res.status(200).json({ status: 'success', data: { workspaces } });
    }),

    getById: asyncHandler(async(req, res) => {
        const workspace = await workspaceService.getById(req.params.id, req.user._id);
        res.status(200).json({ status: 'success', data: { workspace } });
    }),

    update: asyncHandler(async(req, res) => {
        const workspace = await workspaceService.update(req.params.id, req.user._id, req.body);
        res.status(200).json({ status: 'success', data: { workspace } });
    }),

    getMembers: asyncHandler(async(req, res) => {
        const members = await workspaceService.getMembers(req.params.id, req.user._id);
        res.status(200).json({ status: 'success', data: { members } });
    }),

    getPublicInfo: asyncHandler(async(req, res) => {
        const workspace = await workspaceService.getPublicBySlugOrId(req.params.slug);
        res.status(200).json({ status: 'success', data: { workspace } });
    }),

    submitJoinRequest: asyncHandler(async(req, res) => {
        const result = await workspaceService.submitJoinRequest(req.user._id, req.params.slugOrId, req.body);
        res.status(201).json({ status: 'success', data: result });
    }),

    getMyJoinRequest: asyncHandler(async(req, res) => {
        const result = await workspaceService.getMyJoinRequest(req.user._id, req.params.slugOrId);
        res.status(200).json({ status: 'success', data: result });
    }),

    listJoinRequests: asyncHandler(async(req, res) => {
        const requests = await workspaceService.listJoinRequests(req.params.id, req.user._id);
        res.status(200).json({ status: 'success', data: { requests } });
    }),

    approveJoinRequest: asyncHandler(async(req, res) => {
        const result = await workspaceService.approveJoinRequest(req.params.id, req.params.requestId, req.user._id, req.body);
        res.status(200).json({ status: 'success', data: result });
    }),

    rejectJoinRequest: asyncHandler(async(req, res) => {
        const result = await workspaceService.rejectJoinRequest(req.params.id, req.params.requestId, req.user._id, req.body);
        res.status(200).json({ status: 'success', data: result });
    })
};
