import mongoose from 'mongoose';
import { z } from 'zod';
import { aiProvider } from '../../integrations/ai.provider.js';
import { aiPolicy } from './aiPolicy.js';
import { env } from '../../config/env.js';
import { Enquiry } from '../enquiries/enquiry.model.js';
import { Task } from '../tasks/task.model.js';
import { resolveRoleScope } from '../tasks/task.service.js';

const SUPPORTED_TRIGGERS = ['webhook', 'schedule', 'enquiry_created', 'manual'];
const SUPPORTED_ACTIONS = [
    'send_email',
    'http_request',
    'create_task',
    'assign_enquiry',
    'send_notification',
    'ai_generate'
];
const SUPPORTED_OPERATORS = ['equals', 'not_equals', 'contains', 'greater_than', 'less_than', 'exists'];

const triggerNodeSchema = z.object({
    type: z.literal('trigger'),
    actionType: z.enum(SUPPORTED_TRIGGERS).optional().default('webhook'),
    title: z.string().trim().min(1).max(120),
    config: z.record(z.any()).optional()
});

const conditionNodeSchema = z.object({
    type: z.literal('condition'),
    title: z.string().trim().min(1).max(120),
    config: z.object({
        field: z.string().trim().min(1),
        operator: z.enum(SUPPORTED_OPERATORS),
        value: z.any()
    })
});

const actionNodeSchema = z.object({
    type: z.literal('action'),
    actionType: z.enum(SUPPORTED_ACTIONS),
    title: z.string().trim().min(1).max(120),
    config: z.record(z.any()).optional()
});

const suggestedNodeSchema = z.union([triggerNodeSchema, conditionNodeSchema, actionNodeSchema]);

export const DEFAULT_NODE_RECOMMENDATIONS = [
    { type: 'trigger', actionType: 'webhook', title: 'Incoming Customer Lead' },
    { type: 'condition', title: 'Score >= 70', config: { field: 'score', operator: 'greater_than', value: 70 } },
    { type: 'action', actionType: 'ai_generate', title: 'Generate Personalized Offer' },
    { type: 'action', actionType: 'send_email', title: 'Send Email via Mailer' }
];

const buildWorkspaceAssistantContext = async ({
    workspaceId,
    userId,
    userRole,
    globalRole,
    userDepartment
}) => {
    const empty = {
        scope: 'workspace',
        enquiries: { todayTotal: 0, last7DaysTotal: 0, byStatus: {}, byCategory: {} },
        tasks: { pendingCount: 0, completedCount: 0, topEmployee: null }
    };
    if (!workspaceId || mongoose.connection.readyState !== 1) {
        return empty;
    }

    const wsObjId = new mongoose.Types.ObjectId(workspaceId);
    const { isOwnerOrAdmin, isEmployee } = resolveRoleScope({
        userRole,
        globalRole,
        userDepartment
    });
    // Manager elevation must come from the verified workspace role only,
    // never from the global account role.
    const isManager = String(userRole || '').toLowerCase() === 'manager';
    const fullWorkspaceAccess = isOwnerOrAdmin || isManager || !isEmployee;

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const sevenDaysAgo = new Date(startOfToday);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);

    const enqFilter = { workspaceId: wsObjId };
    const taskFilter = { workspaceId: wsObjId };
    if (!fullWorkspaceAccess && userId && mongoose.Types.ObjectId.isValid(String(userId))) {
        const uid = new mongoose.Types.ObjectId(String(userId));
        enqFilter.assignedTo = uid;
        taskFilter.assignedTo = uid;
    }

    const [todayTotal, last7DaysTotal, statusAgg, categoryAgg, pendingTasks, completedTasks, topEmpAgg] =
        await Promise.all([
            Enquiry.countDocuments({ ...enqFilter, createdAt: { $gte: startOfToday } }),
            Enquiry.countDocuments({ ...enqFilter, createdAt: { $gte: sevenDaysAgo } }),
            Enquiry.aggregate([
                { $match: enqFilter },
                { $group: { _id: '$status', count: { $sum: 1 } } }
            ]),
            Enquiry.aggregate([
                { $match: enqFilter },
                { $group: { _id: '$category', count: { $sum: 1 } } }
            ]),
            Task.countDocuments({
                ...taskFilter,
                status: { $in: ['todo', 'pending', 'in_progress', 'review'] }
            }),
            Task.countDocuments({
                ...taskFilter,
                status: { $in: ['done', 'completed', 'delivered', 'resolved'] }
            }),
            fullWorkspaceAccess
                ? Task.aggregate([
                      {
                          $match: {
                              workspaceId: wsObjId,
                              status: { $in: ['done', 'completed', 'delivered', 'resolved'] },
                              assignedTo: { $ne: null }
                          }
                      },
                      { $group: { _id: '$assignedTo', resolvedTasks: { $sum: 1 } } },
                      { $sort: { resolvedTasks: -1 } },
                      { $limit: 1 },
                      {
                          $lookup: {
                              from: 'users',
                              localField: '_id',
                              foreignField: '_id',
                              as: 'user'
                          }
                      }
                  ])
                : Promise.resolve([])
        ]);

    const byStatus = {};
    for (const row of statusAgg) {
        if (row._id) byStatus[row._id] = row.count;
    }
    const byCategory = {};
    for (const row of categoryAgg) {
        if (row._id) byCategory[row._id] = row.count;
    }

    const topRow = topEmpAgg?.[0];
    const topEmployee = topRow
        ? {
              name: topRow.user?.[0]?.name || 'Staff Member',
              resolvedTasks: topRow.resolvedTasks
          }
        : null;

    return {
        scope: fullWorkspaceAccess ? 'workspace' : 'assigned_only',
        enquiries: {
            todayTotal,
            last7DaysTotal,
            byStatus,
            byCategory
        },
        tasks: {
            pendingCount: pendingTasks,
            completedCount: completedTasks,
            ...(fullWorkspaceAccess ? { topEmployee } : {})
        }
    };
};

const buildGroundedFallbackAnswer = (prompt = '', ctx = {}) => {
    const q = String(prompt || '').toLowerCase();
    const { enquiries = {}, tasks = {} } = ctx;
    const isHindi = /\b(aaj|kitni|kitne|kaun|kya|batao|baki|pending|kaise|kitna)\b/i.test(q);

    if (/\b(today|aaj|enquir|lead|equir)\b/i.test(q)) {
        const catParts = Object.entries(enquiries.byCategory || {})
            .map(([k, v]) => `${k}: ${v}`)
            .join(', ');
        return isHindi
            ? `Aaj ${enquiries.todayTotal || 0} nayi enquiries aayi hain (pichle 7 din mein total ${enquiries.last7DaysTotal || 0}).${catParts ? ` Category breakdown: ${catParts}.` : ''} Abhi ${tasks.pendingCount || 0} pending tasks aur ${tasks.completedCount || 0} completed tasks hain.`
            : `Today there are ${enquiries.todayTotal || 0} new enquiries (${enquiries.last7DaysTotal || 0} in the last 7 days).${catParts ? ` Categories: ${catParts}.` : ''} Pending tasks: ${tasks.pendingCount || 0}.`;
    }
    if (/\b(top|best|employee|staff|kaun)\b/i.test(q)) {
        if (ctx.scope === 'assigned_only') {
            return `You currently have ${tasks.completedCount || 0} completed tasks and ${tasks.pendingCount || 0} pending tasks assigned to you.`;
        }
        return tasks.topEmployee
            ? `Top employee by completed tasks is ${tasks.topEmployee.name} with ${tasks.topEmployee.resolvedTasks} completed task(s).`
            : 'No completed employee tasks found in the current workspace data yet.';
    }
    if (/\b(task|pending|baki)\b/i.test(q)) {
        return `There are currently ${tasks.pendingCount || 0} pending task(s) and ${tasks.completedCount || 0} completed task(s).`;
    }
    return `Live summary — Enquiries today: ${enquiries.todayTotal || 0}, last 7 days: ${enquiries.last7DaysTotal || 0}. Tasks pending: ${tasks.pendingCount || 0}, completed: ${tasks.completedCount || 0}.`;
};

export const aiService = {
    chat: async (prompt, model, context = {}, authContext = {}) => {
        const requestedModel = model || env.GEMINI_MODEL || 'gemini-2.5-flash';
        const selectedModel = aiPolicy.isAllowedModel(requestedModel)
            ? requestedModel
            : (env.GEMINI_MODEL || 'gemini-2.5-flash');

        const workspaceData = await buildWorkspaceAssistantContext(authContext);
        const contextPrompt = [
            context?.workflowId ? `Inspecting workflow ID ${context.workflowId}.` : '',
            'Answer ONLY from the following live workspace JSON data. If the data does not contain the answer, clearly say so. Match the user language (English, Hindi, or Hinglish).',
            `Workspace Data: ${JSON.stringify(workspaceData)}`
        ]
            .filter(Boolean)
            .join('\n');

        const systemPrompt = aiPolicy.filterSystemPrompt(contextPrompt);
        const response = await aiProvider.generateCompletion(prompt, {
            model: selectedModel,
            systemPrompt,
            workspaceId: authContext.workspaceId
        });

        if (response.source === 'mock') {
            return {
                ...response,
                content: buildGroundedFallbackAnswer(prompt, workspaceData),
                contextUsed: workspaceData
            };
        }

        return {
            ...response,
            contextUsed: workspaceData
        };
    },

    suggestNodes: async (goal, workspaceId = null) => {
        const cleanGoal = aiPolicy.sanitizeUserInput(goal, 1000);
        if (!cleanGoal) {
            return { recommendations: DEFAULT_NODE_RECOMMENDATIONS, source: 'mock' };
        }

        const systemPrompt = [
            'Generate a compact 3-5 node workflow automation plan for the user goal.',
            `Allowed trigger actionTypes: ${SUPPORTED_TRIGGERS.join(', ')}.`,
            `Allowed action actionTypes: ${SUPPORTED_ACTIONS.join(', ')}.`,
            `Allowed condition operators: ${SUPPORTED_OPERATORS.join(', ')}.`,
            'Return JSON object with key "recommendations" containing an array of node objects.'
        ].join(' ');

        const { data, source, limited } = await aiProvider.generateJsonWithMeta(cleanGoal, {
            workspaceId,
            systemPrompt,
            schemaHint:
                '{ "recommendations": [ { "type": "trigger|condition|action", "actionType"?: "string", "title": "string", "config"?: {} } ] }'
        });

        const rawList = Array.isArray(data) ? data : Array.isArray(data?.recommendations) ? data.recommendations : [];
        const validNodes = [];
        for (const item of rawList) {
            const parsed = suggestedNodeSchema.safeParse(item);
            if (parsed.success) {
                validNodes.push(parsed.data);
            }
        }

        if (validNodes.length > 0) {
            return {
                recommendations: validNodes,
                source,
                ...(limited ? { limited: true } : {})
            };
        }

        return {
            recommendations: DEFAULT_NODE_RECOMMENDATIONS,
            source: 'mock',
            ...(limited ? { limited: true } : {})
        };
    }
};
