import { Router } from 'express';
import { teamController } from './team.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireWorkspace } from '../../middleware/requireWorkspace.js';

const router = Router();
router.use(authenticate, requireWorkspace);

router.get('/', teamController.list);
router.patch('/:memberId/deactivate', teamController.deactivate);
router.patch('/:memberId/reactivate', teamController.reactivate);

export default router;
