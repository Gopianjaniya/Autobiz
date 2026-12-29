import { Router } from 'express';
import { webhookController } from './webhook.controller.js';
import { whatsappController } from '../whatsapp/whatsapp.controller.js';

const router = Router();

// Meta / Instagram Webhook verification & Auto-DM events
router.get('/meta', webhookController.verifyMeta);
router.post('/meta', webhookController.receiveMeta);

// WhatsApp Cloud API Webhook verification & incoming customer messages
router.get('/whatsapp', whatsappController.verifyWebhook);
router.post('/whatsapp', whatsappController.receiveWebhook);

router.post('/:hookId', webhookController.receive);

export default router;