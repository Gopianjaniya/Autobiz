import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { AppError } from '../../utils/AppError.js';

const GRAPH_BASE = 'https://graph.facebook.com/v21.0';

export const whatsappProvider = {
    isConfigured: () => {
        const token = process.env.WHATSAPP_TOKEN || env.WHATSAPP_TOKEN || '';
        const phoneNumberId =
            process.env.WHATSAPP_PHONE_NUMBER_ID || env.WHATSAPP_PHONE_NUMBER_ID || '';
        return Boolean(token.trim() && phoneNumberId.trim());
    },

    /**
     * Sends a WhatsApp text message from the single Workspace Cloud API number.
     * Falls back cleanly to a local dev simulator when WHATSAPP_TOKEN /
     * WHATSAPP_PHONE_NUMBER_ID are not yet configured.
     */
    sendTextMessage: async ({ to, text }) => {
        const token = (process.env.WHATSAPP_TOKEN || env.WHATSAPP_TOKEN || '').trim();
        const phoneNumberId = (
            process.env.WHATSAPP_PHONE_NUMBER_ID ||
            env.WHATSAPP_PHONE_NUMBER_ID ||
            ''
        ).trim();

        if (!to || !text) {
            throw new AppError('Recipient WhatsApp number and message text are required', 400);
        }

        if (!token || !phoneNumberId) {
            logger.info(`[WhatsApp Dev Simulator] Outgoing message to ${to}: "${text.slice(0, 80)}"`);
            return {
                waMessageId: `sim_wa_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                status: 'sent',
                simulated: true
            };
        }

        const url = `${GRAPH_BASE}/${encodeURIComponent(phoneNumberId)}/messages`;
        let res;
        try {
            res = await fetch(url, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    messaging_product: 'whatsapp',
                    to: String(to).replace(/\D/g, ''),
                    type: 'text',
                    text: { body: text }
                }),
                signal: AbortSignal.timeout(20000)
            });
        } catch (err) {
            throw new AppError(`WhatsApp Cloud API unreachable: ${err.message}`, 502);
        }

        let json = {};
        try {
            json = await res.json();
        } catch {
            /* ignore non-JSON body */
        }

        if (!res.ok || json.error) {
            const msg = json?.error?.message || `HTTP ${res.status}`;
            logger.warn(`WhatsApp Cloud API send failed: ${msg}`);
            throw new AppError(`WhatsApp API: ${msg}`, res.status === 401 ? 401 : 502);
        }

        return {
            waMessageId: json?.messages?.[0]?.id || '',
            status: 'sent',
            simulated: false
        };
    }
};
