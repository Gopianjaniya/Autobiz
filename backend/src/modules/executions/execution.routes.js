import { Router } from 'express';
import { executionController } from './execution.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireWorkspace } from '../../middleware/requireWorkspace.js';
import { authorize } from '../../middleware/authorize.js';
import { PERMISSIONS } from '../../security/permissions.js';

const router = Router();

router.use(authenticate, requireWorkspace);

router.route('/')
    .get(authorize(PERMISSIONS.WORKFLOW_READ), executionController.getAll)
    .post(authorize(PERMISSIONS.WORKFLOW_EXECUTE), executionController.create);

router.route('/:id')
    .get(authorize(PERMISSIONS.WORKFLOW_READ), executionController.getById);

export default router;
