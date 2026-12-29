import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireWorkspace } from '../../middleware/requireWorkspace.js';
import { authorize } from '../../middleware/authorize.js';
import { PERMISSIONS } from '../../security/permissions.js';
import { whatsappController } from './whatsapp.controller.js';

const router = Router();

router.use(authenticate, requireWorkspace);
router.get('/status', whatsappController.getStatus);
router.get('/threads', authorize(PERMISSIONS.ENQUIRY_MANAGE), whatsappController.getThreads);

export default router;
