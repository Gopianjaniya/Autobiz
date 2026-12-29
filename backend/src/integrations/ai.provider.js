import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { safeFetch } from '../security/safeHttpClient.js';
import { aiPolicy } from '../modules/ai/aiPolicy.js';

const AI_TIMEOUT_MS = 8000;
const dailyUsageMap = new Map();

const getDateKey = (date = new Date()) => date.toISOString().slice(0, 10);

const pruneOldQuotaEntries = (todayKey) => {
    for (const k of dailyUsageMap.keys()) {
        if (!k.endsWith(`:${todayKey}`)) {
            dailyUsageMap.delete(k);
        }
    }
};

export const aiDailyQuota = {
    consume: async (workspaceId, limit = env.AI_DAILY_LIMIT_PER_WORKSPACE) => {
        if (!workspaceId) return { allowed: true, limited: false, count: 0 };
        const effectiveLimit = Number.isFinite(Number(limit)) && Number(limit) > 0 ? Number(limit) : 50;
        const today = getDateKey();
        const key = `ai_quota:${String(workspaceId)}:${today}`;

        // Optional Redis client support if attached
        const redisClient = globalThis.__autobizRedisClient || null;
        if (redisClient && typeof redisClient.incr === 'function') {
            try {
                const count = await redisClient.incr(key);
                if (count === 1 && typeof redisClient.expire === 'function') {
                    await redisClient.expire(key, 86400);
                }
                return { allowed: count <= effectiveLimit, limited: count > effectiveLimit, count };
            } catch (err) {
                logger.warn(`Redis AI quota fallback to memory: ${err.message}`);
            }
        }

        pruneOldQuotaEntries(today);
        const current = dailyUsageMap.get(key) || 0;
        if (current >= effectiveLimit) {
            return { allowed: false, limited: true, count: current };
        }
        const next = current + 1;
        dailyUsageMap.set(key, next);
        return { allowed: true, limited: false, count: next };
    },

    getCount: (workspaceId) => {
        if (!workspaceId) return 0;
        return dailyUsageMap.get(`ai_quota:${String(workspaceId)}:${getDateKey()}`) || 0;
    },

    reset: () => dailyUsageMap.clear()
};

const isUsableKey = (val, placeholderPrefix = 'mock') =>
    Boolean(val && typeof val === 'string' && val.trim().length > 8 && !val.trim().startsWith(placeholderPrefix));

const buildFallbackCompletion = (prompt, model, limited = false) => {
    const clean = String(prompt || '').trim();
    let mockContent = `[AutoBiz - ${model}]: I have analyzed your request "${clean.slice(0, 140)}".\n\nHere is what I recommend for your workflow:\n1. Automate data collection with Webhook trigger\n2. Filter high-priority events using Condition Node\n3. Execute AI summary and notify team.\n\nAll systems operational!`;
    if (/^(hi|hello|hey|namaste)\b/i.test(clean)) {
        mockContent = 'Hello! I am AutoBiz. How can I assist you with enquiries, orders, tasks, or workflows today?';
    }
    return {
        model,
        content: mockContent,
        usage: { prompt_tokens: 15, completion_tokens: 45, total_tokens: 60 },
        source: 'mock',
        ...(limited ? { limited: true } : {})
    };
};

const stripJsonFences = (raw = '') => {
    return String(raw || '')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
};

const parseJsonSafe = (raw = '') => {
    const cleaned = stripJsonFences(raw);
    try {
        return JSON.parse(cleaned);
    } catch {
        const match = cleaned.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
        if (match) {
            try {
                return JSON.parse(match[1]);
            } catch {
                /* fall through */
            }
        }
        return null;
    }
};

const GEMINI_FALLBACK_MODELS = [
    'gemini-3.1-flash-lite-preview',
    'gemini-3-flash-preview',
    'gemini-flash-latest'
];

const callGeminiSingle = async (targetModel, prompt, { systemPrompt, json, temperature, maxOutputTokens, timeout, parts }) => {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent`;

    const userParts = Array.isArray(parts) && parts.length > 0 ? parts : [{ text: prompt }];

    const body = {
        contents: [
            {
                role: 'user',
                parts: userParts
            }
        ],
        ...(systemPrompt
            ? {
                  systemInstruction: {
                      parts: [{ text: systemPrompt }]
                  }
              }
            : {}),
        generationConfig: {
            temperature: typeof temperature === 'number' ? temperature : 0.3,
            maxOutputTokens: typeof maxOutputTokens === 'number' ? maxOutputTokens : 1024,
            ...(json ? { responseMimeType: 'application/json' } : {})
        }
    };

    const response = await safeFetch(url, {
        method: 'POST',
        timeout: timeout || AI_TIMEOUT_MS,
        headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': env.GEMINI_API_KEY
        },
        body: JSON.stringify(body)
    });

    if (!response.ok) {
        const errText = await response.text().catch(() => '');
        const err = new Error(`Gemini HTTP ${response.status}${errText ? `: ${errText.slice(0, 180)}` : ''}`);
        err.httpStatus = response.status;
        throw err;
    }

    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text || typeof text !== 'string') {
        throw new Error('Gemini returned empty candidate text');
    }

    return {
        model: targetModel,
        content: text,
        usage: data?.usageMetadata || { prompt_tokens: 10, completion_tokens: 20 },
        source: 'gemini'
    };
};

const callGemini = async (prompt, options) => {
    const primary = options.model || env.GEMINI_MODEL || 'gemini-3.1-flash-lite-preview';
    const candidates = [primary, ...GEMINI_FALLBACK_MODELS.filter((m) => m !== primary)];
    let lastError = null;

    for (const candidateModel of candidates) {
        try {
            return await callGeminiSingle(candidateModel, prompt, options);
        } catch (err) {
            lastError = err;
            // Only fall back to another Gemini model when the model ID is retired (404) or overloaded (503)
            if (err.httpStatus !== 404 && err.httpStatus !== 503) {
                throw err;
            }
        }
    }
    throw lastError;
};

const callOpenAI = async (prompt, { model, systemPrompt, json, temperature, maxOutputTokens, timeout }) => {
    const targetModel = model && model.startsWith('gpt') ? model : 'gpt-4o-mini';
    const response = await safeFetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        timeout: timeout || AI_TIMEOUT_MS,
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${env.OPENAI_API_KEY}`
        },
        body: JSON.stringify({
            model: targetModel,
            temperature: typeof temperature === 'number' ? temperature : 0.3,
            max_tokens: typeof maxOutputTokens === 'number' ? maxOutputTokens : 1024,
            ...(json ? { response_format: { type: 'json_object' } } : {}),
            messages: [
                { role: 'system', content: systemPrompt || 'You are AutoBiz assistant.' },
                { role: 'user', content: prompt }
            ]
        })
    });

    if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(`OpenAI HTTP ${response.status}${errText ? `: ${errText.slice(0, 180)}` : ''}`);
    }

    const data = await response.json();
    const text = data?.choices?.[0]?.message?.content;
    if (!text || typeof text !== 'string') {
        throw new Error('OpenAI returned empty message content');
    }

    return {
        model: targetModel,
        content: text,
        usage: data?.usage || { prompt_tokens: 10, completion_tokens: 20 },
        source: 'openai'
    };
};

export const aiProvider = {
    generateCompletion: async (prompt, options = {}) => {
        const providerChoice = (options.provider || env.AI_PROVIDER || 'gemini').toLowerCase();
        const defaultModel = providerChoice === 'openai' ? 'gpt-4o-mini' : (env.GEMINI_MODEL || 'gemini-2.5-flash');
        const requestedModel = options.model && aiPolicy.isAllowedModel(options.model) ? options.model : defaultModel;
        const safePrompt = aiPolicy.sanitizeUserInput(prompt, aiPolicy.maxPromptLength);
        const safeSystemPrompt = aiPolicy.filterSystemPrompt(options.systemPrompt || '');

        logger.info(`[AIProvider] Running inference (${providerChoice}, model=${requestedModel})`);

        // Per-workspace daily rate limit check
        if (options.workspaceId) {
            const quota = await aiDailyQuota.consume(options.workspaceId, options.dailyLimit);
            if (!quota.allowed) {
                logger.warn(`[AIProvider] Daily limit reached for workspace ${options.workspaceId}`);
                return buildFallbackCompletion(safePrompt, requestedModel, true);
            }
        }

        if (providerChoice === 'gemini' && isUsableKey(env.GEMINI_API_KEY)) {
            try {
                const geminiModel = requestedModel.startsWith('gemini') ? requestedModel : (env.GEMINI_MODEL || 'gemini-2.5-flash');
                return await callGemini(safePrompt, { ...options, model: geminiModel, systemPrompt: safeSystemPrompt });
            } catch (err) {
                logger.warn(`[AIProvider] Gemini error, falling back to mock: ${err.message}`);
            }
        } else if (providerChoice === 'openai' && isUsableKey(env.OPENAI_API_KEY)) {
            try {
                return await callOpenAI(safePrompt, { ...options, model: requestedModel, systemPrompt: safeSystemPrompt });
            } catch (err) {
                logger.warn(`[AIProvider] OpenAI error, falling back to mock: ${err.message}`);
            }
        }

        return buildFallbackCompletion(safePrompt, requestedModel, false);
    },

    generateJsonWithMeta: async (prompt, options = {}) => {
        const schemaLine = options.schemaHint
            ? `Respond ONLY with valid JSON matching this schema: ${options.schemaHint}`
            : 'Respond ONLY with valid JSON.';
        const combinedSystem = [options.systemPrompt || '', schemaLine].filter(Boolean).join('\n');

        const res = await aiProvider.generateCompletion(prompt, {
            ...options,
            systemPrompt: combinedSystem,
            json: true
        });

        if (!res || res.source === 'mock') {
            return { data: null, source: 'mock', model: res?.model || env.GEMINI_MODEL, limited: Boolean(res?.limited) };
        }

        const parsed = parseJsonSafe(res.content);
        if (parsed === null) {
            logger.warn('[AIProvider] generateJson failed to parse JSON output');
        }
        return {
            data: parsed,
            source: parsed !== null ? res.source : 'mock',
            model: res.model,
            limited: Boolean(res.limited)
        };
    },

    analyzeImageJson: async (buffer, mimeType, prompt, options = {}) => {
        const providerChoice = (options.provider || env.AI_PROVIDER || 'gemini').toLowerCase();
        const targetModel = options.model && aiPolicy.isAllowedModel(options.model)
            ? options.model
            : (env.GEMINI_MODEL || 'gemini-2.5-flash');

        if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
            return { data: null, source: 'mock', model: targetModel, limited: false };
        }

        if (options.workspaceId) {
            const quota = await aiDailyQuota.consume(options.workspaceId, options.dailyLimit);
            if (!quota.allowed) {
                logger.warn(`[AIProvider] Daily limit reached for workspace ${options.workspaceId}`);
                return { data: null, source: 'mock', model: targetModel, limited: true };
            }
        }

        if (providerChoice === 'gemini' && isUsableKey(env.GEMINI_API_KEY)) {
            try {
                const schemaLine = options.schemaHint
                    ? `Respond ONLY with valid JSON matching this schema: ${options.schemaHint}`
                    : 'Respond ONLY with valid JSON.';
                const systemPrompt = aiPolicy.filterSystemPrompt(
                    [options.systemPrompt || '', schemaLine].filter(Boolean).join('\n')
                );
                const res = await callGemini(prompt, {
                    model: targetModel,
                    systemPrompt,
                    json: true,
                    timeout: options.timeout || 12000,
                    parts: [
                        { text: aiPolicy.sanitizeUserInput(prompt, 1000) },
                        {
                            inlineData: {
                                mimeType: mimeType || 'image/jpeg',
                                data: buffer.toString('base64')
                            }
                        }
                    ]
                });
                const parsed = parseJsonSafe(res.content);
                if (parsed !== null) {
                    return { data: parsed, source: 'gemini', model: res.model, limited: false };
                }
            } catch (err) {
                logger.warn(`[AIProvider] Gemini Vision error, falling back to mock: ${err.message}`);
            }
        }

        return { data: null, source: 'mock', model: targetModel, limited: false };
    },

    generateJson: async (prompt, options = {}) => {
        const result = await aiProvider.generateJsonWithMeta(prompt, options);
        return result.data;
    }
};
