import { Router } from 'express';
import { searchController } from './search.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireWorkspace } from '../../middleware/requireWorkspace.js';
import { authorize } from '../../middleware/authorize.js';
import { PERMISSIONS } from '../../security/permissions.js';

const router = Router();

router.use(authenticate, requireWorkspace);

router.get('/', authorize(PERMISSIONS.WORKFLOW_READ), searchController.search);

export default router;