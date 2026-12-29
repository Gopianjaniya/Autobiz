import { Router } from 'express';
import { taskController } from './task.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireWorkspace } from '../../middleware/requireWorkspace.js';
import { authorize } from '../../middleware/authorize.js';
import { PERMISSIONS } from '../../security/permissions.js';
import { validate } from '../../middleware/validate.js';
import { createTaskSchema } from './task.validation.js';

const router = Router();

router.use(authenticate, requireWorkspace);

router.route('/')
    .get(authorize(PERMISSIONS.TASK_MANAGE), taskController.getAll)
    .post(authorize(PERMISSIONS.TASK_MANAGE), validate(createTaskSchema), taskController.create);

router.route('/:id')
    .patch(authorize(PERMISSIONS.TASK_MANAGE), taskController.update)
    .delete(authorize(PERMISSIONS.TASK_MANAGE), taskController.delete);

export default router;
