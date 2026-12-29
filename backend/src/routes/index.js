import { Router } from 'express';
import authRoutes from '../modules/auth/auth.routes.js';
import userRoutes from '../modules/users/user.routes.js';
import workspaceRoutes from '../modules/workspaces/workspace.routes.js';
import invitationRoutes from '../modules/invitations/invitation.routes.js';
import workflowRoutes from '../modules/workflows/workflow.routes.js';
import executionRoutes from '../modules/executions/execution.routes.js';
import triggerRoutes from '../modules/triggers/trigger.routes.js';
import webhookRoutes from '../modules/webhooks/webhook.routes.js';
import aiRoutes from '../modules/ai/ai.routes.js';
import integrationRoutes from '../modules/integrations/integration.routes.js';
import enquiryRoutes from '../modules/enquiries/enquiry.routes.js';
import taskRoutes from '../modules/tasks/task.routes.js';
import analyticsRoutes from '../modules/analytics/analytics.routes.js';
import notificationRoutes from '../modules/notifications/notification.routes.js';
import auditRoutes from '../modules/audit/audit.routes.js';
import dashboardRoutes from '../modules/dashboard/dashboard.routes.js';
import searchRoutes from '../modules/search/search.routes.js';
import productRoutes from '../modules/products/product.routes.js';
import storeRoutes from '../modules/store/store.routes.js';
import autoStoryRoutes from '../modules/autostory/autoStory.routes.js';
import teamRoutes from '../modules/team/team.routes.js';
import whatsappRoutes from '../modules/whatsapp/whatsapp.routes.js';
import { authenticate } from '../middleware/authenticate.js';
import { workspaceController } from '../modules/workspaces/workspace.controller.js';
import { ensureDatabaseConnection, getDatabaseStatus } from '../config/database.js';
import { env } from '../config/env.js';

const router = Router();

// Health check
router.get('/health', (req, res) => {
    res.status(200).json({
        status: 'healthy',
        database: getDatabaseStatus(),
        timestamp: new Date().toISOString(),
        service: 'AutoBiz API Engine'
    });
});

// Ensure MongoDB is connected before database-backed routes buffer for 10s
router.use(async(req, res, next) => {
    if (env.NODE_ENV === 'test') return next();
    const ok = await ensureDatabaseConnection();
    if (!ok) {
        return res.status(503).json({
            status: 'error',
            message: 'Database connection unavailable. Retrying automatically — please try again in a moment.'
        });
    }
    return next();
});

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/workspaces', workspaceRoutes);
router.use('/invitations', invitationRoutes);
router.use('/employee-invitations', invitationRoutes);
router.use('/workflows', workflowRoutes);
router.use('/executions', executionRoutes);
router.use('/triggers', triggerRoutes);
router.use('/webhooks', webhookRoutes);
router.use('/ai', aiRoutes);
router.use('/integrations', integrationRoutes);
router.use('/enquiries', enquiryRoutes);
router.use('/tasks', taskRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/notifications', notificationRoutes);
router.use('/audit', auditRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/search', searchRoutes);
router.use('/products', productRoutes);
router.use('/store', storeRoutes);
router.use('/autostory', autoStoryRoutes);
router.use('/team', teamRoutes);
router.use('/whatsapp', whatsappRoutes);
router.get('/organization/me', authenticate, workspaceController.getAll);

export default router;