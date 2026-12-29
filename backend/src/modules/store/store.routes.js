import { Router } from 'express';
import { storeController } from './store.controller.js';

/**
 * Fully PUBLIC storefront routes — no authentication required.
 * Mounted at /api/v1/store
 */
const router = Router();

router.get('/:orgSlug', storeController.getStorefront);
router.post('/:orgSlug/enquiries', storeController.createPublicEnquiry);
router.post('/:orgSlug/whatsapp-lead', storeController.logWhatsappLead);
router.get('/:orgSlug/products/:productId/story-image', storeController.getStoryImage);

export default router;
