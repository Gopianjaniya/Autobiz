import { Router } from 'express';
import { dashboardController } from './dashboard.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireWorkspace } from '../../middleware/requireWorkspace.js';
import { authorize } from '../../middleware/authorize.js';
import { PERMISSIONS } from '../../security/permissions.js';

const router = Router();

router.use(authenticate, requireWorkspace);

router.get('/overview', authorize(PERMISSIONS.DASHBOARD_VIEW), dashboardController.getOverview);
router.get('/enquiries-trend', authorize(PERMISSIONS.DASHBOARD_VIEW), dashboardController.getEnquiriesTrend);
router.get('/enquiry-breakdown', authorize(PERMISSIONS.DASHBOARD_VIEW), dashboardController.getEnquiryBreakdown);
router.get('/recent-executions', authorize(PERMISSIONS.WORKFLOW_READ), dashboardController.getRecentExecutions);
router.get('/status', authorize(PERMISSIONS.DASHBOARD_VIEW), dashboardController.getStatus);
router.get('/sidebar-badges', authorize(PERMISSIONS.DASHBOARD_VIEW), dashboardController.getSidebarBadges);
router.get('/briefing', authorize(PERMISSIONS.DASHBOARD_VIEW), dashboardController.getBriefing);

export default router;
