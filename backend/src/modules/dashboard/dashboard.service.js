import mongoose from 'mongoose';
import { Enquiry } from '../enquiries/enquiry.model.js';
import { Task } from '../tasks/task.model.js';
import { Execution } from '../executions/execution.model.js';
import { Workflow } from '../workflows/workflow.model.js';
import { Workspace } from '../workspaces/workspace.model.js';
import { JoinRequest } from '../workspaces/joinRequest.model.js';
import { User } from '../users/user.model.js';
import { ChatMessage } from '../whatsapp/chatMessage.model.js';
import { aiProvider } from '../../integrations/ai.provider.js';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../config/logger.js';
import { resolveRoleScope } from '../tasks/task.service.js';

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const getDateRanges = (timeframe = '7d', fromParam, toParam) => {
    const now = new Date();
    let currentFrom, currentTo = new Date();
    let prevFrom, prevTo;
    let label = '7 days';

    switch (timeframe?.toLowerCase()) {
        case 'today': {
            currentFrom = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
            currentTo = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
            prevFrom = new Date(currentFrom.getTime() - 24 * 60 * 60 * 1000);
            prevTo = new Date(currentTo.getTime() - 24 * 60 * 60 * 1000);
            label = 'day';
            break;
        }
        case '30d':
        case 'last 30 days': {
            currentFrom = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
            prevFrom = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);
            prevTo = currentFrom;
            label = '30 days';
            break;
        }
        case '90d':
        case 'last 90 days': {
            currentFrom = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
            prevFrom = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);
            prevTo = currentFrom;
            label = '90 days';
            break;
        }
        case 'custom': {
            if (fromParam && toParam) {
                currentFrom = new Date(fromParam);
                currentTo = new Date(toParam);
                const diff = Math.max(currentTo.getTime() - currentFrom.getTime(), 1000);
                prevFrom = new Date(currentFrom.getTime() - diff);
                prevTo = currentFrom;
                label = 'period';
            } else {
                currentFrom = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
                prevFrom = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
                prevTo = currentFrom;
                label = '7 days';
            }
            break;
        }
        case '7d':
        case 'last 7 days':
        default: {
            currentFrom = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
            prevFrom = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
            prevTo = currentFrom;
            label = '7 days';
            break;
        }
    }

    return {
        currentPeriod: { from: currentFrom, to: currentTo },
        previousPeriod: { from: prevFrom, to: prevTo },
        label
    };
};

const calcTrend = (current, previous, label, invert = false) => {
    if (previous === 0) {
        if (current === 0) {
            return {
                trend: `0% vs prev ${label}`,
                trendType: 'neutral',
                percentage: 0
            };
        }
        return {
            trend: `+${current} vs prev ${label}`,
            trendType: invert ? 'down-red' : 'up-green',
            percentage: 100
        };
    }
    const diff = current - previous;
    const pct = Math.round((diff / previous) * 100);
    const sign = pct >= 0 ? '+' : '';
    const isPositive = pct >= 0;

    let trendType;
    if (invert) {
        trendType = pct <= 0 ? 'up-green' : 'down-red';
    } else {
        trendType = isPositive ? 'up-green' : 'down-red';
    }

    return {
        trend: `${sign}${pct}% vs prev ${label}`,
        trendType,
        percentage: pct
    };
};

export const dashboardService = {
    getOverview: async(workspaceId, timeframe = '7d', fromParam, toParam) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }

        const { currentPeriod, previousPeriod, label } = getDateRanges(timeframe, fromParam, toParam);
        const wsObjectId = new mongoose.Types.ObjectId(workspaceId);

        // Card 1: Total Enquiries in selected date range
        const currentEnquiries = await Enquiry.countDocuments({
            workspaceId: wsObjectId,
            createdAt: { $gte: currentPeriod.from, $lte: currentPeriod.to }
        });
        const prevEnquiries = await Enquiry.countDocuments({
            workspaceId: wsObjectId,
            createdAt: { $gte: previousPeriod.from, $lte: previousPeriod.to }
        });
        const enquiriesTrend = calcTrend(currentEnquiries, prevEnquiries, label, false);

        // Card 2: Unique Enquiries successfully automated
        // Count distinct enquiries that have isAutomated: true or have successful workflow execution
        const currentAutomated = await Enquiry.countDocuments({
            workspaceId: wsObjectId,
            isAutomated: true,
            createdAt: { $gte: currentPeriod.from, $lte: currentPeriod.to }
        });
        const prevAutomated = await Enquiry.countDocuments({
            workspaceId: wsObjectId,
            isAutomated: true,
            createdAt: { $gte: previousPeriod.from, $lte: previousPeriod.to }
        });
        const automatedTrend = calcTrend(currentAutomated, prevAutomated, label, false);

        // Card 3: Pending Tasks (Backlog: open statuses: 'todo', 'in_progress', 'review')
        const pendingTasks = await Task.countDocuments({
            workspaceId: wsObjectId,
            status: { $in: ['todo', 'in_progress', 'review'] }
        });
        const urgentTasks = await Task.countDocuments({
            workspaceId: wsObjectId,
            status: { $in: ['todo', 'in_progress', 'review'] },
            priority: 'urgent'
        });

        // Card 4: Failed Runs in selected date range
        const currentFailedRuns = await Execution.countDocuments({
            workspaceId: wsObjectId,
            status: 'failed',
            createdAt: { $gte: currentPeriod.from, $lte: currentPeriod.to }
        });
        const prevFailedRuns = await Execution.countDocuments({
            workspaceId: wsObjectId,
            status: 'failed',
            createdAt: { $gte: previousPeriod.from, $lte: previousPeriod.to }
        });
        const failedRunsTrend = calcTrend(currentFailedRuns, prevFailedRuns, label, true);

        // Department-specific metrics
        const [
            salesTotal,
            salesInProgress,
            salesWon,
            supportTotal,
            supportInProgress,
            supportResolved,
            deliveryTotal,
            deliveryInProgress,
            deliveryDelivered
        ] = await Promise.all([
            Enquiry.countDocuments({ workspaceId: wsObjectId, category: 'Sales', createdAt: { $gte: currentPeriod.from, $lte: currentPeriod.to } }),
            Enquiry.countDocuments({ workspaceId: wsObjectId, category: 'Sales', status: 'in_progress' }),
            Enquiry.countDocuments({ workspaceId: wsObjectId, category: 'Sales', status: 'resolved' }),
            Enquiry.countDocuments({ workspaceId: wsObjectId, category: 'Support', createdAt: { $gte: currentPeriod.from, $lte: currentPeriod.to } }),
            Enquiry.countDocuments({ workspaceId: wsObjectId, category: 'Support', status: 'in_progress' }),
            Enquiry.countDocuments({ workspaceId: wsObjectId, category: 'Support', status: 'resolved' }),
            Enquiry.countDocuments({ workspaceId: wsObjectId, category: 'Delivery', createdAt: { $gte: currentPeriod.from, $lte: currentPeriod.to } }),
            Enquiry.countDocuments({ workspaceId: wsObjectId, category: 'Delivery', status: 'in_progress' }),
            Enquiry.countDocuments({ workspaceId: wsObjectId, category: 'Delivery', status: 'resolved' })
        ]);

        return {
            period: {
                timeframe,
                from: currentPeriod.from,
                to: currentPeriod.to,
                label
            },
            cards: {
                totalEnquiries: {
                    value: currentEnquiries,
                    trend: enquiriesTrend.trend,
                    trendType: enquiriesTrend.trendType,
                    percentage: enquiriesTrend.percentage
                },
                automated: {
                    value: currentAutomated,
                    trend: automatedTrend.trend,
                    trendType: automatedTrend.trendType,
                    percentage: automatedTrend.percentage
                },
                pendingTasks: {
                    value: pendingTasks,
                    trend: urgentTasks > 0 ? `${urgentTasks} urgent tasks` : (pendingTasks > 0 ? `${pendingTasks} active in backlog` : 'all clear'),
                    trendType: urgentTasks > 0 ? 'down-red' : (pendingTasks > 0 ? 'up-blue' : 'up-green'),
                    urgentCount: urgentTasks
                },
                failedRuns: {
                    value: currentFailedRuns,
                    trend: failedRunsTrend.trend,
                    trendType: currentFailedRuns > 0 ? 'down-red' : 'up-green',
                    percentage: failedRunsTrend.percentage
                }
            },
            departmentStats: {
                sales: {
                    totalLeads: salesTotal,
                    inProgress: salesInProgress,
                    dealsWon: salesWon,
                    conversionRate: salesTotal > 0 ? Math.round((salesWon / salesTotal) * 100) : 0
                },
                support: {
                    totalComplaints: supportTotal,
                    inProgress: supportInProgress,
                    resolved: supportResolved,
                    resolutionRate: supportTotal > 0 ? Math.round((supportResolved / supportTotal) * 100) : 0
                },
                delivery: {
                    totalDeliveries: deliveryTotal,
                    inProgress: deliveryInProgress,
                    delivered: deliveryDelivered,
                    successRate: deliveryTotal > 0 ? Math.round((deliveryDelivered / deliveryTotal) * 100) : 0
                }
            }
        };
    },

    getEnquiriesTrend: async(workspaceId, timeframe = '7d', fromParam, toParam) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }

        const { currentPeriod } = getDateRanges(timeframe, fromParam, toParam);
        const wsObjectId = new mongoose.Types.ObjectId(workspaceId);

        // Aggregate enquiries bucketed by day and category
        const pipeline = [
            {
                $match: {
                    workspaceId: wsObjectId,
                    createdAt: { $gte: currentPeriod.from, $lte: currentPeriod.to }
                }
            },
            {
                $group: {
                    _id: {
                        dateStr: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
                        category: { $ifNull: ['$category', 'Others'] }
                    },
                    count: { $sum: 1 }
                }
            }
        ];

        const results = await Enquiry.aggregate(pipeline);

        // Build continuous date intervals from currentPeriod.from to currentPeriod.to
        const dayMap = new Map();
        const start = new Date(currentPeriod.from);
        const end = new Date(currentPeriod.to);

        for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
            const dateStr = d.toISOString().split('T')[0];
            const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
            dayMap.set(dateStr, {
                date: dateStr,
                day: dayName,
                sales: 0,
                support: 0,
                delivery: 0,
                others: 0,
                total: 0
            });
        }

        // Populate aggregated counts
        for (const r of results) {
            const entry = dayMap.get(r._id.dateStr);
            if (entry) {
                const cat = (r._id.category || 'Others').toLowerCase();
                if (cat === 'sales') entry.sales += r.count;
                else if (cat === 'support') entry.support += r.count;
                else if (cat === 'delivery') entry.delivery += r.count;
                else entry.others += r.count;
                entry.total += r.count;
            }
        }

        return Array.from(dayMap.values());
    },

    getEnquiryBreakdown: async(workspaceId, timeframe = '7d', fromParam, toParam) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }

        const { currentPeriod } = getDateRanges(timeframe, fromParam, toParam);
        const wsObjectId = new mongoose.Types.ObjectId(workspaceId);

        const pipeline = [
            {
                $match: {
                    workspaceId: wsObjectId,
                    createdAt: { $gte: currentPeriod.from, $lte: currentPeriod.to }
                }
            },
            {
                $group: {
                    _id: { $ifNull: ['$category', 'Others'] },
                    count: { $sum: 1 }
                }
            }
        ];

        const aggregated = await Enquiry.aggregate(pipeline);

        let total = 0;
        const counts = {
            Sales: 0,
            Support: 0,
            Delivery: 0,
            Others: 0
        };

        for (const item of aggregated) {
            const cat = item._id;
            const cnt = item.count;
            total += cnt;
            if (counts[cat] !== undefined) {
                counts[cat] += cnt;
            } else if (cat.toLowerCase() === 'general' || cat.toLowerCase() === 'other') {
                counts.Others += cnt;
            } else {
                counts.Others += cnt;
            }
        }

        // Calculate accurate percentage with rounding
        const calculatePct = (count) => (total > 0 ? Math.round((count / total) * 100) : 0);

        return {
            totalEnquiries: total,
            categories: [
                { name: 'Sales', count: counts.Sales, percentage: calculatePct(counts.Sales), color: '#3b82f6' },
                { name: 'Support', count: counts.Support, percentage: calculatePct(counts.Support), color: '#8b5cf6' },
                { name: 'Delivery', count: counts.Delivery, percentage: calculatePct(counts.Delivery), color: '#f59e0b' },
                { name: 'Others', count: counts.Others, percentage: calculatePct(counts.Others), color: '#64748b' }
            ]
        };
    },

    getRecentExecutions: async(workspaceId, limit = 5) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }

        const executions = await Execution.find({ workspaceId })
            .populate('workflowId', 'title')
            .sort({ createdAt: -1 })
            .limit(Number(limit));

        return executions.map((exec) => {
            const workflowName = exec.workflowId?.title || 'Automated Pipeline';
            return {
                _id: exec._id,
                id: exec._id,
                workflowId: exec.workflowId?._id || exec.workflowId,
                name: workflowName,
                workflowName,
                status: exec.status,
                triggerType: exec.triggerType,
                durationMs: exec.durationMs || 0,
                error: exec.error ? String(exec.error).slice(0, 150) : null,
                createdAt: exec.createdAt
            };
        });
    },

    getStatus: async(workspaceId) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }

        const wsObjectId = new mongoose.Types.ObjectId(workspaceId);

        const [activeWorkflows, failedRuns24h, totalWorkflows] = await Promise.all([
            Workflow.countDocuments({ workspaceId: wsObjectId, status: 'active' }),
            Execution.countDocuments({
                workspaceId: wsObjectId,
                status: 'failed',
                createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
            }),
            Workflow.countDocuments({ workspaceId: wsObjectId })
        ]);

        let automationStatus = 'active';
        let statusText = 'AutoBiz Active';

        if (activeWorkflows === 0) {
            automationStatus = 'idle';
            statusText = 'No Active Pipelines';
        } else if (failedRuns24h > 5) {
            automationStatus = 'degraded';
            statusText = 'Pipelines Degraded';
        }

        return {
            status: automationStatus,
            text: statusText,
            activeWorkflows,
            totalWorkflows,
            failedRuns24h,
            systemHealth: 'operational',
            timestamp: new Date()
        };
    },

    getSidebarBadges: async(workspaceId, userId = null, userRole = null, globalRole = null, userDepartment = null) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }
        const wsObjectId = new mongoose.Types.ObjectId(workspaceId);
        const { isOwnerOrAdmin, isEmployee, effectiveDept } = resolveRoleScope({
            userRole,
            globalRole,
            userDepartment
        });

        const enqFilter = {
            workspaceId: wsObjectId,
            status: { $in: ['new', 'in_progress', 'reopened'] }
        };
        const taskFilter = {
            workspaceId: wsObjectId,
            status: { $in: ['todo', 'pending', 'in_progress', 'review'] }
        };

        if (!isOwnerOrAdmin && isEmployee) {
            const enqOr = [];
            const taskOr = [];
            if (userId && mongoose.Types.ObjectId.isValid(String(userId))) {
                const uid = new mongoose.Types.ObjectId(String(userId));
                enqOr.push({ assignedTo: uid });
                taskOr.push({ assignedTo: uid });
            }
            if (effectiveDept) {
                const deptRegex = new RegExp(`^${escapeRegex(effectiveDept)}$`, 'i');
                enqOr.push({ category: deptRegex });
                taskOr.push({ department: deptRegex });
            }
            if (enqOr.length > 0) enqFilter.$or = enqOr;
            if (taskOr.length > 0) taskFilter.$or = taskOr;
        }

        const [enquiriesBadge, tasksBadge] = await Promise.all([
            Enquiry.countDocuments(enqFilter),
            Task.countDocuments(taskFilter)
        ]);

        return {
            enquiries: enquiriesBadge,
            tasks: tasksBadge
        };
    },

    /**
     * AI Daily Briefing — 2-3 line summary of today's workspace stats.
     * Highlights are built deterministically from real counts (links can never lie);
     * only the narrative sentence comes from the AI. Cached once per workspace per day.
     */
    getBriefing: async(workspaceId, { refresh = false, userId = null, userRole = null, globalRole = null, userDepartment = null } = {}) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }

        const wsObjectId = new mongoose.Types.ObjectId(workspaceId);
        const { isOwnerOrAdmin, isEmployee, effectiveDept } = resolveRoleScope({
            userRole,
            globalRole,
            userDepartment
        });
        const isScopedEmployee = isEmployee && !isOwnerOrAdmin;

        const now = new Date();
        const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
        const startOfYesterday = new Date(startOfToday.getTime() - 24 * 60 * 60 * 1000);

        const workspace = await Workspace.findById(wsObjectId).select('briefingCache').lean();
        if (!workspace) {
            throw new AppError('Workspace not found', 404);
        }

        const cache = workspace.briefingCache;
        if (!refresh && cache && cache.date === todayKey && cache.briefing) {
            return {
                briefing: cache.briefing,
                highlights: Array.isArray(cache.highlights) ? cache.highlights : [],
                generatedAt: cache.generatedAt,
                source: cache.source || 'cache',
                cached: true
            };
        }

        // ---- Deterministic stats (scoped for employees) ----
        const enqBase = { workspaceId: wsObjectId };
        const taskBase = { workspaceId: wsObjectId };
        if (isScopedEmployee) {
            const enqOr = [];
            const taskOr = [];
            if (userId && mongoose.Types.ObjectId.isValid(String(userId))) {
                const uid = new mongoose.Types.ObjectId(String(userId));
                enqOr.push({ assignedTo: uid });
                taskOr.push({ assignedTo: uid });
            }
            if (effectiveDept) {
                const deptRegex = new RegExp(`^${escapeRegex(effectiveDept)}$`, 'i');
                enqOr.push({ category: deptRegex });
                taskOr.push({ department: deptRegex });
            }
            if (enqOr.length > 0) enqBase.$or = enqOr;
            if (taskOr.length > 0) taskBase.$or = taskOr;
        }

        const doneTaskStatuses = ['done', 'completed', 'delivered', 'resolved'];
        const [
            enquiriesToday,
            enquiriesYesterday,
            openEnquiries,
            hotLeads,
            pendingTasks,
            overdueTasks,
            unreadMessages,
            pendingJoins
        ] = await Promise.all([
            Enquiry.countDocuments({ ...enqBase, createdAt: { $gte: startOfToday } }),
            Enquiry.countDocuments({ ...enqBase, createdAt: { $gte: startOfYesterday, $lt: startOfToday } }),
            Enquiry.countDocuments({ ...enqBase, status: { $in: ['new', 'reopened', 'in_progress'] } }),
            Enquiry.countDocuments({ ...enqBase, leadScore: { $gte: 70 }, status: { $in: ['new', 'reopened', 'in_progress'] } }),
            Task.countDocuments({ ...taskBase, status: { $in: ['todo', 'pending', 'in_progress', 'review'] } }),
            Task.countDocuments({ ...taskBase, status: { $in: ['todo', 'pending', 'in_progress', 'review'] }, dueDate: { $lt: now } }),
            ChatMessage.countDocuments({ workspaceId: wsObjectId, senderType: 'customer', isReadByOwner: false }),
            isScopedEmployee
                ? Promise.resolve(0)
                : JoinRequest.countDocuments({ workspaceId: wsObjectId, status: 'pending' })
        ]);

        // Top performer today (owner view only)
        let topPerformer = null;
        if (!isScopedEmployee) {
            try {
                const topAgg = await Enquiry.aggregate([
                    { $match: { workspaceId: wsObjectId, resolvedAt: { $gte: startOfToday }, assignedTo: { $ne: null } } },
                    { $group: { _id: '$assignedTo', count: { $sum: 1 } } },
                    { $sort: { count: -1 } },
                    { $limit: 1 }
                ]);
                if (topAgg[0]?._id) {
                    const u = await User.findById(topAgg[0]._id).select('name');
                    if (u) topPerformer = { name: u.name, count: topAgg[0].count };
                }
            } catch (aggErr) {
                logger.warn(`Briefing top performer skipped: ${aggErr.message}`);
            }
        }

        // ---- Highlights (deterministic — built from real counts only) ----
        const enqLink = isScopedEmployee ? '/employee/enquiries' : '/enquiries';
        const taskLink = isScopedEmployee ? '/employee/tasks' : '/tasks';
        const inboxLink = isScopedEmployee ? '/employee/whatsapp' : '/whatsapp-inbox';
        const highlights = [];

        if (enquiriesToday > 0) {
            const delta = enquiriesYesterday > 0
                ? Math.round(((enquiriesToday - enquiriesYesterday) / enquiriesYesterday) * 100)
                : null;
            highlights.push({
                icon: 'trending-up',
                text: delta === null
                    ? `${enquiriesToday} new enquiries today`
                    : `${enquiriesToday} enquiries today (${delta >= 0 ? '+' : ''}${delta}% vs yesterday)`,
                link: enqLink
            });
        }
        if (hotLeads > 0) {
            highlights.push({ icon: 'flame', text: `${hotLeads} hot lead${hotLeads > 1 ? 's' : ''} waiting for a reply`, link: enqLink });
        }
        if (overdueTasks > 0) {
            highlights.push({ icon: 'alert', text: `${overdueTasks} task${overdueTasks > 1 ? 's' : ''} overdue`, link: taskLink });
        }
        if (unreadMessages > 0) {
            highlights.push({ icon: 'message-circle', text: `${unreadMessages} unread customer message${unreadMessages > 1 ? 's' : ''}`, link: inboxLink });
        }
        if (!isScopedEmployee && pendingJoins > 0) {
            highlights.push({ icon: 'users', text: `${pendingJoins} join request${pendingJoins > 1 ? 's' : ''} pending approval`, link: '/team' });
        }
        if (topPerformer) {
            highlights.push({ icon: 'trophy', text: `${topPerformer.name} resolved ${topPerformer.count} ${topPerformer.count > 1 ? 'enquiries' : 'enquiry'} today`, link: '/team' });
        }

        const stats = {
            date: todayKey,
            enquiriesToday,
            enquiriesYesterday,
            openEnquiries,
            hotLeads,
            pendingTasks,
            overdueTasks,
            unreadCustomerMessages: unreadMessages,
            pendingJoinRequests: pendingJoins,
            topPerformer
        };

        // ---- AI narrative (one compact call; falls back to a template) ----
        const template = [
            enquiriesToday > 0 ? `${enquiriesToday} new enquiries today` : 'No new enquiries yet today',
            hotLeads > 0 ? `${hotLeads} hot leads waiting` : null,
            pendingTasks > 0 ? `${pendingTasks} tasks open` : null,
            overdueTasks > 0 ? `${overdueTasks} overdue` : null
        ].filter(Boolean).join(', ');

        let briefing = '';
        let source = 'template';
        try {
            const res = await aiProvider.generateCompletion(
                `Daily workspace stats (JSON): ${JSON.stringify(stats)}`,
                {
                    workspaceId,
                    temperature: 0.4,
                    dailyLimit: 20,
                    systemPrompt: [
                        'You are the AutoBiz daily briefing assistant for an Indian retail/service business owner.',
                        'Write ONE short paragraph (2-3 sentences, max 45 words) summarizing what needs attention today.',
                        'Use ONLY the numbers provided — never invent figures. Mention the most urgent item first.',
                        'Plain text only: no markdown, no bullet points, no emoji. Friendly professional tone.'
                    ].join(' ')
                }
            );
            if (res && res.source !== 'mock' && res.content) {
                briefing = String(res.content).trim().slice(0, 600);
                source = res.source || 'ai';
            }
        } catch (aiErr) {
            logger.warn(`Briefing AI skipped, using template: ${aiErr.message}`);
        }

        if (!briefing) {
            briefing = `Today so far: ${template}. Open enquiries: ${openEnquiries}.`;
        }

        const generatedAt = new Date();
        await Workspace.updateOne(
            { _id: wsObjectId },
            {
                $set: {
                    briefingCache: {
                        date: todayKey,
                        briefing,
                        highlights,
                        source,
                        generatedAt
                    }
                }
            }
        ).catch(() => {});

        return {
            briefing,
            highlights,
            generatedAt,
            source,
            cached: false
        };
    }
};
