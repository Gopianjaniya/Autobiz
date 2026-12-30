import { logger } from '../config/logger.js';
import { safeFetch } from '../security/safeHttpClient.js';
import { aiProvider } from '../integrations/ai.provider.js';

export const interpolateTemplate = (template = '', context = {}) => {
    return String(template || '').replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (_match, keyPath) => {
        const val = keyPath.split('.').reduce((acc, part) => (acc != null ? acc[part] : undefined), context);
        return val !== undefined && val !== null ? String(val) : '';
    });
};

export const actionRegistry = {
    actions: new Map(),

    register(actionName, handler) {
        this.actions.set(actionName, handler);
    },

    async run(actionName, config, context) {
        const handler = this.actions.get(actionName);
        if (!handler) {
            throw new Error(`Action handler '${actionName}' not registered`);
        }
        return await handler(config, context);
    }
};

// Built-in Actions
actionRegistry.register('send_email', async(config = {}, context = {}) => {
    const { emailProvider } = await import('../integrations/email.provider.js');
    const recipient = config.recipient || context.email || context.webhookPayload?.email;
    logger.info(`[Action: send_email] Sending to: ${recipient}`);
    if (!recipient) {
        throw new Error('send_email action requires a recipient email address');
    }

    const subject = config.subject || 'AutoBiz workflow notification';
    const bodyText = config.body || config.text || config.message || 'Your workflow run completed.';
    const result = await emailProvider.sendEmail({
        to: recipient,
        subject,
        text: bodyText,
        html: config.html || `<p>${String(bodyText).replace(/</g, '&lt;')}</p>`
    });
    return { delivered: Boolean(result.success), recipient, messageId: result.messageId || null };
});

actionRegistry.register('http_request', async(config = {}, context = {}) => {
    logger.info(`[Action: http_request] Requesting: ${config.url}`);
    if (!config.url) throw new Error('HTTP Request requires a URL');

    // Real execution — transport failures AND non-2xx responses are reported as failures
    let res;
    try {
        res = await safeFetch(config.url, {
            method: config.method || 'GET',
            headers: config.headers || {},
            body: config.body ? JSON.stringify(config.body) : undefined
        });
    } catch (err) {
        throw new Error(`HTTP Request failed: ${err.message}`);
    }
    const text = await res.text();
    if (!res.ok) {
        throw new Error(`HTTP Request failed with status ${res.status}: ${text.slice(0, 200)}`);
    }
    return { status: res.status, ok: true, data: text.slice(0, 500) };
});

actionRegistry.register('create_task', async(config = {}, context = {}) => {
    const taskTitle = config.title || `Follow up: ${context.customerName || 'Customer'} (${context.category || 'General'})`;
    logger.info(`[Action: create_task] Creating task: ${taskTitle}`);

    if (context.workspaceId) {
        try {
            const { Task } = await import('../modules/tasks/task.model.js');
            const task = await Task.create({
                workspaceId: context.workspaceId,
                title: taskTitle,
                description: config.description || context.message || '',
                status: 'todo',
                priority: config.priority || context.priority || 'medium',
                assignedTo: config.assignedTo || null
            });
            return { taskId: task._id.toString(), title: task.title, status: 'created' };
        } catch (err) {
            logger.warn(`Task model create skipped: ${err.message}`);
        }
    }
    return { taskId: 'task_' + Date.now(), title: taskTitle };
});

actionRegistry.register('assign_enquiry', async(config = {}, context = {}) => {
    logger.info(`[Action: assign_enquiry] Assigning enquiry: ${context.enquiryId} to ${config.assignedTo}`);
    if (context.workspaceId && context.enquiryId && config.assignedTo) {
        try {
            const { Enquiry } = await import('../modules/enquiries/enquiry.model.js');
            await Enquiry.findByIdAndUpdate(context.enquiryId, { assignedTo: config.assignedTo });
            return { assigned: true, assignedTo: config.assignedTo };
        } catch (err) {
            logger.warn(`Enquiry assign skipped: ${err.message}`);
        }
    }
    return { assigned: false };
});

actionRegistry.register('send_notification', async(config = {}, context = {}) => {
    logger.info(`[Action: send_notification] Notification: ${config.title}`);
    const recipientId = config.userId || context.assignedTo || context.userId;
    if (context.workspaceId && recipientId) {
        try {
            const { Notification } = await import('../modules/notifications/notification.model.js');
            await Notification.create({
                workspaceId: context.workspaceId,
                userId: recipientId,
                title: config.title || 'New Workflow Action',
                message: config.message || `New customer inquiry routed from ${context.customerName || 'Customer'}`,
                type: 'workflow'
            });
            return { notified: true };
        } catch (err) {
            logger.warn(`Notification create skipped: ${err.message}`);
        }
    }
    return { notified: false };
});

actionRegistry.register('ai_generate', async(config = {}, context = {}) => {
    const renderedPrompt = interpolateTemplate(config.prompt || 'Summarize workflow input', context).trim() || 'Default';
    logger.info(`[Action: ai_generate] Running AI inference with prompt: ${renderedPrompt}`);
    try {
        const res = await aiProvider.generateCompletion(renderedPrompt, {
            systemPrompt: config.systemPrompt ? interpolateTemplate(config.systemPrompt, context) : undefined,
            workspaceId: context.workspaceId
        });
        if (res && res.source !== 'mock' && res.content) {
            return {
                output: res.content,
                source: res.source,
                ...(res.limited ? { limited: true } : {})
            };
        }
        return {
            output: `[AutoBiz Generated Summary]: Processed input successfully for prompt '${renderedPrompt}'.`,
            source: 'mock',
            ...(res?.limited ? { limited: true } : {})
        };
    } catch (err) {
        logger.warn(`[Action: ai_generate] fallback used: ${err.message}`);
        return {
            output: `[AutoBiz Generated Summary]: Processed input successfully for prompt '${renderedPrompt}'.`,
            source: 'mock'
        };
    }
});