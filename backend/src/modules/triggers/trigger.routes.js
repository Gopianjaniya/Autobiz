import { Router } from 'express';
import { triggerService } from './trigger.service.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireWorkspace } from '../../middleware/requireWorkspace.js';
import { authorize } from '../../middleware/authorize.js';
import { PERMISSIONS } from '../../security/permissions.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

const router = Router();

router.use(authenticate, requireWorkspace);

router.get('/', authorize(PERMISSIONS.WORKFLOW_READ), asyncHandler(async(req, res) => {
    const triggers = await triggerService.listByWorkspace(req.workspaceId);
    res.status(200).json({ status: 'success', data: { triggers } });
}));

router.post('/', authorize(PERMISSIONS.WORKFLOW_UPDATE), asyncHandler(async(req, res) => {
    const trigger = await triggerService.create(req.workspaceId, req.body);
    res.status(201).json({ status: 'success', data: { trigger } });
}));

export default router;