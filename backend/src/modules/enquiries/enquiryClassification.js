import { z } from 'zod';
import { aiProvider } from '../../integrations/ai.provider.js';
import { aiPolicy } from '../ai/aiPolicy.js';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';

const VALID_DEPARTMENTS = ['Sales', 'Delivery', 'Support', 'Operations', 'Others'];
const VALID_CATEGORIES = ['Sales', 'Support', 'Delivery', 'Others'];
const VALID_PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const VALID_SENTIMENTS = ['positive', 'neutral', 'negative'];

const normalizeDeptValue = (raw = '') => {
    const clean = String(raw || '').trim().toLowerCase();
    if (clean === 'sales') return 'Sales';
    if (clean === 'delivery') return 'Delivery';
    if (clean === 'support') return 'Support';
    if (clean === 'operations') return 'Operations';
    return 'Others';
};

const aiClassificationSchema = z.object({
    department: z.string().optional(),
    category: z.string().optional(),
    confidence: z.coerce.number().min(0).max(1).optional().default(0.9),
    reason: z.string().trim().max(240).optional().default(''),
    priority: z.enum(VALID_PRIORITIES).optional().default('medium'),
    sentiment: z.enum(VALID_SENTIMENTS).optional().default('neutral'),
    summary: z.string().trim().max(200).optional().default(''),
    draftReply: z.string().trim().max(500).optional().default(''),
    leadScore: z.coerce.number().min(0).max(100).optional().default(null),
    leadScoreReason: z.string().trim().max(240).optional().default('')
});

const isHinglishOrHindi = (text = '') =>
    /[\u0900-\u097F]|\b(hai|hain|kya|chahiye|batao|bhejo|hoga|milega|kab|aaj|kal|kitne|kitna|karo|kripya|dhanyawad|bhai|ji|nahi|nhi|par)\b/i.test(
        text
    );

const PRE_SALE_PATTERNS =
    /\b(interested|interested\s+in|want\s+to\s+buy|looking\s+to\s+buy|planning\s+to\s+buy|price|pricing|rate|mrp|cost|quote|quotation|buy|purchase|discount|offer|deal|emi|bajaj\s+card|finance|demo|book|booking|availab(?:le|ility)|in\s+stock|stock|details|delivery\s+details|share\s+delivery|delivery\s+charges?|shipping\s+charges?|delivery\s+time|cod\s+available|cash\s+on\s+delivery|commercial|bulk|wholesale|chahiye|lena\s+hai|kitne\s+ka|kya\s+rate|rate\s+batao)\b/i;

const POST_ORDER_PATTERNS =
    /\b(order\s*#\s*\d+|#\d{3,}|order\s*id|tracking\s*id|tracking\s*number|awb|waybill|track\s+(?:my\s+)?order|where\s+is\s+my\s+order|order\s+delivery\s+status|delivery\s+status|already\s+ordered|order\s+confirm|order\s+placed|dispatched|out\s+for\s+delivery|in\s+transit|courier\s+status|kab\s+tak\s+deliver|deliver\s+kab\s+hoga|kab\s+pahunchega|order\s+kab\s+aayega|kaha\s+pahuncha)\b/i;

const DISPATCH_SECONDARY_PATTERNS =
    /\b(tracking|track|courier|dispatch|transit|delayed|shipped|shipment)\b/i;

const SUPPORT_PATTERNS =
    /\b(broken|bug|error|issue|help|login|failed|not\s+working|nahi\s+chal\s+raha|nahi\s+kar\s+raha|cooling\s+nahi|kaam\s+nahi|crash|problem|ticket|support|repair|service|servicing|gas\s+refill|warranty|return|refund|replace|replacement|exchange|defect|defective|damaged|fault|faulty|complaint|complain|technician|mechanic|kharaab|kharab|kharabi)\b/i;

export const classifyEnquiryHeuristic = (subject = '', message = '') => {
    const combinedText = `${subject} ${message}`.trim().toLowerCase();

    const hasPreSale = PRE_SALE_PATTERNS.test(combinedText);
    const hasPostOrder = POST_ORDER_PATTERNS.test(combinedText);
    const hasDispatchSecondary = DISPATCH_SECONDARY_PATTERNS.test(combinedText);
    const hasSupport = SUPPORT_PATTERNS.test(combinedText);

    // 1. Support: post-purchase faults, repairs, technician requests, returns, refunds, complaints
    if (hasSupport && !hasPreSale) {
        return {
            department: 'Support',
            category: 'Support',
            classificationStatus: 'classified',
            confidenceScore: 0.9,
            confidence: 0.9,
            reason: 'Matched post-purchase support, repair, or complaint signals.'
        };
    }

    // 2. Post-purchase Delivery: ONLY when order ID / dispatch / tracking / post-order status phrases appear without pre-sale buying signals
    if (hasPostOrder && !hasPreSale) {
        return {
            department: 'Delivery',
            category: 'Delivery',
            classificationStatus: 'classified',
            confidenceScore: 0.92,
            confidence: 0.92,
            reason: 'Matched post-purchase order dispatch or delivery tracking query.'
        };
    }

    // 3. Pre-purchase Sales: buying interest, product pricing, availability, EMI, or pre-sale delivery details
    if (hasPreSale) {
        return {
            department: 'Sales',
            category: 'Sales',
            classificationStatus: 'classified',
            confidenceScore: 0.92,
            confidence: 0.92,
            reason: 'Pre-purchase product inquiry or buying interest (including pre-sale delivery questions).'
        };
    }

    // 4. Support catch-all when mixed (e.g. price question with urgent broken/issue mention handled safely)
    if (hasSupport) {
        return {
            department: 'Support',
            category: 'Support',
            classificationStatus: 'classified',
            confidenceScore: 0.88,
            confidence: 0.88,
            reason: 'Matched support or service issue keywords.'
        };
    }

    // 5. Secondary courier/dispatch tracking fallback (no pre-sale signals)
    if (hasDispatchSecondary) {
        return {
            department: 'Delivery',
            category: 'Delivery',
            classificationStatus: 'classified',
            confidenceScore: 0.88,
            confidence: 0.88,
            reason: 'Matched courier, dispatch, or transit tracking keywords.'
        };
    }

    return {
        department: 'Others',
        category: 'Others',
        classificationStatus: 'classified',
        confidenceScore: 0.55,
        confidence: 0.55,
        reason: 'No explicit purchase-stage or service keywords detected.'
    };
};

export const buildFallbackEnquiryInsights = ({
    subject = '',
    message = '',
    category = 'Others',
    priority = 'medium',
    customerName = 'Customer',
    productName = ''
} = {}) => {
    const rawMsg = String(message || subject || '').trim();
    const combined = `${subject} ${rawMsg}`.toLowerCase();

    let sentiment = 'neutral';
    if (/(broken|issue|problem|delayed|complaint|angry|bad|kharab|not working|urgent|worst)/i.test(combined)) {
        sentiment = 'negative';
    } else if (/(thanks|thank|interested|great|good|love|fast|please share|best price|confirm)/i.test(combined)) {
        sentiment = 'positive';
    }

    const resolvedCat = VALID_CATEGORIES.includes(category) ? category : 'Others';
    const summaryBase = productName
        ? `${resolvedCat}: ${productName} — ${rawMsg}`
        : `${resolvedCat}: ${rawMsg}`;
    const summary = summaryBase.replace(/\s+/g, ' ').trim().slice(0, 140);

    const safeCustomer = String(customerName || 'ji').trim();
    const productRef = productName ? ` (${productName})` : '';
    const hinglish = isHinglishOrHindi(`${subject} ${rawMsg}`);

    let draftReply = '';
    if (hinglish) {
        if (resolvedCat === 'Support') {
            draftReply = `Namaste ${safeCustomer} ji! Aapki service request${productRef} humein mil gayi hai. Hamari support team jald hi aapse sampark karke problem solve karegi.`;
        } else if (resolvedCat === 'Delivery') {
            draftReply = `Namaste ${safeCustomer} ji! Aapke order${productRef} ki delivery update hum check kar rahe hain. Hamari delivery team turant aapko update degi.`;
        } else {
            draftReply = `Namaste ${safeCustomer} ji! ${productName ? `${productName} mein` : 'Hamare products mein'} ruchi dikhane ke liye dhanyawad! Hum abhi aapko best price aur availability share kar rahe hain.`;
        }
    } else if (resolvedCat === 'Support') {
        draftReply = `Hello ${safeCustomer}, thank you for reaching out regarding${productRef || ' your request'}. Our support specialist is reviewing your issue and will assist you shortly.`;
    } else if (resolvedCat === 'Delivery') {
        draftReply = `Hello ${safeCustomer}, thank you for contacting us regarding your delivery${productRef}. Our delivery team is checking the dispatch status and will update you shortly.`;
    } else {
        draftReply = `Hello ${safeCustomer}, thank you for your interest${productRef}! Our team will share the best pricing, offers, and availability with you right away.`;
    }

    return {
        category: resolvedCat,
        priority: VALID_PRIORITIES.includes(priority) ? priority : 'medium',
        sentiment,
        summary,
        draftReply: draftReply.slice(0, 400),
        source: 'mock'
    };
};

/**
 * Heuristic lead score (0-100) — runs instantly with no AI cost.
 * Used as the initial score on create, and as fallback when AI is unavailable.
 * Signals: purchase intent, urgency, contactability, channel, sentiment.
 */
export const scoreLeadHeuristic = ({
    subject = '',
    message = '',
    source = 'manual',
    priority = 'medium',
    sentiment = 'neutral',
    hasPhone = false
} = {}) => {
    const combined = `${subject} ${message}`.toLowerCase();
    const reasons = [];
    let score = 35; // baseline: a recorded enquiry already shows interest

    if (PRE_SALE_PATTERNS.test(combined)) {
        score += 25;
        reasons.push('purchase intent');
    }
    if (POST_ORDER_PATTERNS.test(combined)) {
        score += 10;
        reasons.push('existing order');
    }
    if (/\b(urgent|asap|immediately|today|tomorrow|aaj|jaldi|turant|kitne\s*din|kab\s*tak|delivery\s*time|eta)\b/i.test(combined)) {
        score += 10;
        reasons.push('time-bound request');
    }
    if (hasPhone) {
        score += 12;
        reasons.push('phone shared');
    }
    if (source === 'whatsapp') {
        score += 8;
        reasons.push('WhatsApp channel');
    } else if (source === 'website') {
        score += 5;
        reasons.push('storefront lead');
    }
    if (priority === 'urgent') score += 10;
    else if (priority === 'high') score += 6;
    if (sentiment === 'positive') score += 5;
    else if (sentiment === 'negative') score -= 8; // complaints convert less as sales leads

    score = Math.max(0, Math.min(100, Math.round(score)));
    return {
        leadScore: score,
        leadScoreReason: (reasons.length ? reasons.join(', ') : 'baseline enquiry interest').slice(0, 240)
    };
};

export const ENQUIRY_CLASSIFICATION_SYSTEM_PROMPT = [
    'You are an intent router for an Indian retail & service business (AutoBiz).',
    'Classify every enquiry strictly by CUSTOMER PURCHASE-STAGE INTENT, never by isolated words like "delivery":',
    '1. "Sales" (Pre-Purchase / Lead / Product & Delivery Info): Any customer expressing buying interest ("interested in", "want to buy", "price", "discount", "EMI", "stock/availability", "share delivery details/charges/time before buying"). Even if "delivery" or "shipping" appears, if the customer has NOT placed an order yet, classify as "Sales".',
    '2. "Delivery" (Post-Purchase / Order Dispatch & Tracking): ONLY when the customer ALREADY placed an order and asks about dispatch, tracking, courier, delivery address update, "order kab pahunchega", "order #1042 kab tak deliver hoga", or "order delivery status".',
    '3. "Support" (Post-Purchase Issues / Repairs / Complaints): Faulty product, installation help, warranty, return/refund, technician visit, or complaints.',
    '4. "leadScore": 0-100 integer — how likely this customer is to convert soon. 70+ = hot (clear buying intent + urgency/contact), 40-69 = warm (interested, no urgency), <40 = cold (vague, support-only, or no intent). Also give a "leadScoreReason" (<= 80 chars) explaining the top 1-2 signals.',
    'Write a brief summary (<= 140 chars) and polite draftReply (<= 400 chars) in the SAME language as the customer (Hindi, Hinglish, or English) without fabricating prices.'
].join(' ');

export const classifyEnquiryWithAI = async ({
    subject = '',
    message = '',
    productName = '',
    workspaceId = null
} = {}) => {
    const safeInput = aiPolicy.sanitizeUserInput(
        `Product: ${productName || 'N/A'}\nSubject: ${subject}\nCustomer Message: ${message}`,
        aiPolicy.maxPromptLength
    );

    try {
        const { data, source, limited } = await aiProvider.generateJsonWithMeta(safeInput, {
            workspaceId,
            model: env.GEMINI_MODEL,
            temperature: 0.1,
            systemPrompt: ENQUIRY_CLASSIFICATION_SYSTEM_PROMPT,
            schemaHint:
                '{ "department": "Sales|Delivery|Support", "confidence": 0.0-1.0, "reason": "short explanation", "priority": "low|medium|high|urgent", "sentiment": "positive|neutral|negative", "summary": "string <= 140 chars", "draftReply": "string <= 400 chars", "leadScore": 0-100 integer, "leadScoreReason": "string <= 80 chars" }'
        });

        if (!data || source === 'mock') {
            return null;
        }

        const parsed = aiClassificationSchema.safeParse(data);
        if (!parsed.success) {
            return null;
        }

        const rawDept = parsed.data.department || parsed.data.category;
        const normalizedDept = normalizeDeptValue(rawDept);
        const finalCategory = VALID_DEPARTMENTS.includes(normalizedDept) ? normalizedDept : 'Others';

        return {
            department: finalCategory,
            category: finalCategory === 'Operations' ? 'Others' : finalCategory,
            confidence: parsed.data.confidence,
            confidenceScore: parsed.data.confidence,
            reason: parsed.data.reason,
            priority: parsed.data.priority,
            sentiment: parsed.data.sentiment,
            summary: parsed.data.summary.slice(0, 140),
            draftReply: parsed.data.draftReply.slice(0, 400),
            leadScore:
                typeof parsed.data.leadScore === 'number' && Number.isFinite(parsed.data.leadScore)
                    ? Math.max(0, Math.min(100, Math.round(parsed.data.leadScore)))
                    : null,
            leadScoreReason: (parsed.data.leadScoreReason || '').slice(0, 240),
            source,
            ...(limited ? { limited: true } : {})
        };
    } catch (err) {
        logger.warn(`AI enquiry classification skipped: ${err.message}`);
        return null;
    }
};

export const classifyEnquiryText = async (subject = '', message = '', options = {}) => {
    const heuristic = classifyEnquiryHeuristic(subject, message);

    const aiResult = await classifyEnquiryWithAI({
        subject,
        message,
        productName: options.productName,
        workspaceId: options.workspaceId
    });
    if (aiResult) {
        return {
            department: aiResult.department,
            category: aiResult.category,
            classificationStatus: 'classified',
            confidenceScore: aiResult.confidence ?? 0.9,
            confidence: aiResult.confidence ?? 0.9,
            reason: aiResult.reason || '',
            priority: aiResult.priority,
            sentiment: aiResult.sentiment,
            summary: aiResult.summary,
            draftReply: aiResult.draftReply,
            leadScore: aiResult.leadScore ?? null,
            leadScoreReason: aiResult.leadScoreReason || '',
            source: aiResult.source
        };
    }

    return heuristic;
};
