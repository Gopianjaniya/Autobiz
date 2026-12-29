import { asyncHandler } from '../../utils/asyncHandler.js';
import { dashboardService } from './dashboard.service.js';

export const dashboardController = {
    getOverview: asyncHandler(async(req, res) => {
        const { timeframe, from, to } = req.query;
        const overview = await dashboardService.getOverview(req.workspaceId, timeframe, from, to);
        res.status(200).json({ status: 'success', data: overview });
    }),

    getEnquiriesTrend: asyncHandler(async(req, res) => {
        const { timeframe, from, to } = req.query;
        const trend = await dashboardService.getEnquiriesTrend(req.workspaceId, timeframe, from, to);
        res.status(200).json({ status: 'success', data: { trend } });
    }),

    getEnquiryBreakdown: asyncHandler(async(req, res) => {
        const { timeframe, from, to } = req.query;
        const breakdown = await dashboardService.getEnquiryBreakdown(req.workspaceId, timeframe, from, to);
        res.status(200).json({ status: 'success', data: breakdown });
    }),

    getRecentExecutions: asyncHandler(async(req, res) => {
        const { limit } = req.query;
        const executions = await dashboardService.getRecentExecutions(req.workspaceId, limit || 5);
        res.status(200).json({ status: 'success', data: { executions } });
    }),

    getStatus: asyncHandler(async(req, res) => {
        const status = await dashboardService.getStatus(req.workspaceId);
        res.status(200).json({ status: 'success', data: status });
    }),

    getSidebarBadges: asyncHandler(async(req, res) => {
        const badges = await dashboardService.getSidebarBadges(
            req.workspaceId,
            req.user?._id,
            req.workspaceRole,
            req.user?.role,
            req.membership?.category
        );
        res.status(200).json({ status: 'success', data: badges });
    }),

    getBriefing: asyncHandler(async(req, res) => {
        const briefing = await dashboardService.getBriefing(req.workspaceId, {
            refresh: String(req.query.refresh || '').toLowerCase() === 'true',
            userId: req.user?._id,
            userRole: req.workspaceRole,
            globalRole: req.user?.role,
            userDepartment: req.membership?.category
        });
        res.status(200).json({ status: 'success', data: briefing });
    })
};
