import { asyncHandler } from '../../utils/asyncHandler.js';
import { whatsappService } from './whatsapp.service.js';
import { whatsappProvider } from './whatsapp.provider.js';
import { verifyMetaWebhookSignature } from '../webhooks/metaSignature.js';

const buildActor = (req) => ({
    userId: req.user?._id,
    userName: req.user?.name || (req.user?.email ? req.user.email.split('@')[0] : 'Team Member'),
    userRole: req.workspaceRole,
    globalRole: req.user?.role,
    userDepartment: req.membership?.category
});

export const whatsappController = {
    getStatus: asyncHandler(async(req, res) => {
        const configured = whatsappProvider.isConfigured();
        res.status(200).json({
            status: 'success',
            data: {
                configured,
                mode: configured ? 'cloud_api' : 'simulator'
            }
        });
    }),

    getThreads: asyncHandler(async (req, res) => {
        const result = await whatsappService.listInboxThreads(
            req.workspaceId,
            req.query,
            buildActor(req)
        );
        res.status(200).json({ status: 'success', data: result });
    }),

    getEnquiryMessages: asyncHandler(async (req, res) => {
        const result = await whatsappService.getEnquiryMessages(
            req.params.id,
            req.workspaceId,
            buildActor(req)
        );
        res.status(200).json({ status: 'success', data: result });
    }),

    sendEnquiryMessage: asyncHandler(async (req, res) => {
        const result = await whatsappService.sendEnquiryMessage(
            req.params.id,
            req.workspaceId,
            buildActor(req),
            req.body?.text
        );
        res.status(201).json({ status: 'success', data: result });
    }),

    markThreadRead: asyncHandler(async (req, res) => {
        const result = await whatsappService.markThreadRead(
            req.params.id,
            req.workspaceId,
            buildActor(req)
        );
        res.status(200).json({ status: 'success', data: result });
    }),

    verifyWebhook: asyncHandler(async (req, res) => {
        const result = whatsappService.verifyWhatsAppChallenge(req.query);
        if (!result.verified) {
            return res.status(403).json({ status: 'fail', message: 'WhatsApp webhook verification failed' });
        }
        return res.status(200).send(result.challenge);
    }),

    receiveWebhook: asyncHandler(async (req, res) => {
        if (!verifyMetaWebhookSignature(req)) {
            return res.status(401).json({ status: 'fail', message: 'Invalid WhatsApp webhook signature' });
        }
        const result = await whatsappService.handleIncomingWebhook(req.body);
        res.status(200).json({ status: 'success', data: result });
    })
};
