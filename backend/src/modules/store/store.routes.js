import { Router } from 'express';
import { storeController } from './store.controller.js';
import { publicLeadRateLimiter } from '../../middleware/rateLimiter.js';

/**
 * Fully PUBLIC storefront routes — no authentication required.
 * Mounted at /api/v1/store
 */
const router = Router();

router.get('/:orgSlug', storeController.getStorefront);
router.post('/:orgSlug/enquiries', publicLeadRateLimiter, storeController.createPublicEnquiry);
router.post('/:orgSlug/whatsapp-lead', publicLeadRateLimiter, storeController.logWhatsappLead);
router.get('/:orgSlug/products/:productId/story-image', storeController.getStoryImage);

export default router;
