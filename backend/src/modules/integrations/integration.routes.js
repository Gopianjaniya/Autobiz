import { Router } from 'express';
import { integrationController } from './integration.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireWorkspace } from '../../middleware/requireWorkspace.js';
import { authorize } from '../../middleware/authorize.js';
import { PERMISSIONS } from '../../security/permissions.js';

const router = Router();

router.use(authenticate, requireWorkspace);

router.route('/')
    .get(authorize(PERMISSIONS.INTEGRATION_MANAGE), integrationController.getAll)
    .post(authorize(PERMISSIONS.INTEGRATION_MANAGE), integrationController.create);

export default router;
