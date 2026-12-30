import { asyncHandler } from '../../utils/asyncHandler.js';
import { webhookService } from './webhook.service.js';
import { metaWebhookService } from './metaWebhook.service.js';
import { verifyMetaWebhookSignature } from './metaSignature.js';

export const webhookController = {
    verifyMeta: asyncHandler(async (req, res) => {
        const result = metaWebhookService.verifyChallenge(req.query);
        if (!result.verified) {
            return res.status(403).json({ status: 'fail', message: 'Webhook verification failed' });
        }
        return res.status(200).send(result.challenge);
    }),

    receiveMeta: asyncHandler(async (req, res) => {
        if (!verifyMetaWebhookSignature(req)) {
            return res.status(401).json({ status: 'fail', message: 'Invalid Meta webhook signature' });
        }
        const result = await metaWebhookService.handleEvent(req.body);
        res.status(200).json({ status: 'success', data: result });
    }),

    receive: asyncHandler(async(req, res) => {
        const hookId = req.params.hookId;
        // Unknown/inactive hook throws AppError(404) from the service (same response for all misses)
        const result = await webhookService.handleIncoming(hookId, req.body, req.headers);
        res.status(200).json({ status: 'success', data: result });
    })
};