import { Router } from 'express';
import { aiController } from './ai.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireWorkspace } from '../../middleware/requireWorkspace.js';
import { authorize } from '../../middleware/authorize.js';
import { PERMISSIONS } from '../../security/permissions.js';
import { validate } from '../../middleware/validate.js';
import { chatCompletionSchema, suggestNodesSchema } from './ai.validation.js';

const router = Router();

router.use(authenticate, requireWorkspace);
router.post('/chat', authorize(PERMISSIONS.AI_CHAT), validate(chatCompletionSchema), aiController.chat);
router.post('/suggest', authorize(PERMISSIONS.AI_CHAT), validate(suggestNodesSchema), aiController.suggest);

export default router;
