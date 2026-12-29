import { Router } from 'express';
import { analyticsService } from './analytics.service.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireWorkspace } from '../../middleware/requireWorkspace.js';
import { authorize } from '../../middleware/authorize.js';
import { PERMISSIONS } from '../../security/permissions.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

const router = Router();

router.use(authenticate, requireWorkspace);

router.get('/', authorize(PERMISSIONS.AUDIT_VIEW), asyncHandler(async(req, res) => {
    const analytics = await analyticsService.getWorkspaceAnalytics(req.workspaceId);
    res.status(200).json({ status: 'success', data: { analytics } });
}));

export default router;
