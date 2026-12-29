import { Router } from 'express';
import { workflowController } from './workflow.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireWorkspace } from '../../middleware/requireWorkspace.js';
import { authorize } from '../../middleware/authorize.js';
import { PERMISSIONS } from '../../security/permissions.js';
import { validate } from '../../middleware/validate.js';
import { createWorkflowSchema, updateWorkflowSchema } from './workflow.validation.js';

const router = Router();

router.use(authenticate, requireWorkspace);

router.route('/')
    .get(authorize(PERMISSIONS.WORKFLOW_READ), workflowController.getAll)
    .post(authorize(PERMISSIONS.WORKFLOW_CREATE), validate(createWorkflowSchema), workflowController.create);

router.route('/:id')
    .get(authorize(PERMISSIONS.WORKFLOW_READ), workflowController.getById)
    .patch(authorize(PERMISSIONS.WORKFLOW_UPDATE), validate(updateWorkflowSchema), workflowController.update)
    .delete(authorize(PERMISSIONS.WORKFLOW_DELETE), workflowController.delete);

export default router;
