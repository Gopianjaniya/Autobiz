import { Router } from 'express';
import { teamController } from './team.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireWorkspace } from '../../middleware/requireWorkspace.js';
import { authorize } from '../../middleware/authorize.js';
import { PERMISSIONS } from '../../security/permissions.js';

const router = Router();
router.use(authenticate, requireWorkspace);

router.get('/', authorize(PERMISSIONS.TEAM_MANAGE), teamController.list);
router.patch('/:memberId/deactivate', authorize(PERMISSIONS.TEAM_MANAGE), teamController.deactivate);
router.patch('/:memberId/reactivate', authorize(PERMISSIONS.TEAM_MANAGE), teamController.reactivate);

export default router;
