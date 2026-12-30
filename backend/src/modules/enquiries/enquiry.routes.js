import { Router } from 'express';
import { enquiryController } from './enquiry.controller.js';
import { whatsappController } from '../whatsapp/whatsapp.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireWorkspace } from '../../middleware/requireWorkspace.js';
import { authorize } from '../../middleware/authorize.js';
import { PERMISSIONS } from '../../security/permissions.js';
import { publicLeadRateLimiter } from '../../middleware/rateLimiter.js';

const router = Router();

// Public enquiry submission (NO authentication). Accepts workspace id or org slug.
router.post('/public/:workspaceId', publicLeadRateLimiter, enquiryController.createPublic);

// Protect all internal enquiry routes with authentication and workspace context
router.use(authenticate, requireWorkspace);

// Production enquiries list & counts
router.get('/counts', authorize(PERMISSIONS.ENQUIRY_MANAGE), enquiryController.getCounts);
router.get('/', authorize(PERMISSIONS.ENQUIRY_MANAGE), enquiryController.list);

// Production Manual / Ingestion creation
router.post('/', authorize(PERMISSIONS.ENQUIRY_MANAGE), enquiryController.create);

// Individual enquiry operations
router.get('/:id', authorize(PERMISSIONS.ENQUIRY_MANAGE), enquiryController.getById);
router.patch('/:id/status', authorize(PERMISSIONS.ENQUIRY_MANAGE), enquiryController.updateStatus);
router.patch('/:id/assign', authorize(PERMISSIONS.ENQUIRY_MANAGE), enquiryController.assign);
router.post('/:id/notes', authorize(PERMISSIONS.ENQUIRY_MANAGE), enquiryController.addNote);
router.post('/:id/ai-reply-draft', authorize(PERMISSIONS.ENQUIRY_MANAGE), enquiryController.generateAiReplyDraft);
router.get('/:id/messages', authorize(PERMISSIONS.ENQUIRY_MANAGE), whatsappController.getEnquiryMessages);
router.post('/:id/messages', authorize(PERMISSIONS.ENQUIRY_MANAGE), whatsappController.sendEnquiryMessage);
router.patch('/:id/messages/read', authorize(PERMISSIONS.ENQUIRY_MANAGE), whatsappController.markThreadRead);

export default router;
