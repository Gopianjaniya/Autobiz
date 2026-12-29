import { Router } from 'express';
import { userController } from './user.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { validate } from '../../middleware/validate.js';
import { updateUserSchema, updateDutyStatusSchema } from './user.validation.js';

const router = Router();

router.use(authenticate);
router.get('/profile', userController.getProfile);
router.patch('/profile', validate(updateUserSchema), userController.updateProfile);
router.patch('/duty-status', validate(updateDutyStatusSchema), userController.updateDutyStatus);

export default router;