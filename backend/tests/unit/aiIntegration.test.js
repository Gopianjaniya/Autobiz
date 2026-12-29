import test from 'node:test';
import assert from 'node:assert';
import { env } from '../../src/config/env.js';
import { aiProvider, aiDailyQuota } from '../../src/integrations/ai.provider.js';
import { aiService, DEFAULT_NODE_RECOMMENDATIONS } from '../../src/modules/ai/ai.service.js';
import { aiPolicy } from '../../src/modules/ai/aiPolicy.js';
import {
    classifyEnquiryText,
    classifyEnquiryHeuristic,
    buildFallbackEnquiryInsights
} from '../../src/modules/enquiries/enquiryClassification.js';
import { actionRegistry } from '../../src/engine/actionRegistry.js';

const withMockEnvAndFetch = async (overrides, mockFetchImpl, fn) => {
    const prevKey = env.GEMINI_API_KEY;
    const prevProvider = env.AI_PROVIDER;
    const prevModel = env.GEMINI_MODEL;
    const prevFetch = globalThis.fetch;

    if ('GEMINI_API_KEY' in overrides) env.GEMINI_API_KEY = overrides.GEMINI_API_KEY;
    if ('AI_PROVIDER' in overrides) env.AI_PROVIDER = overrides.AI_PROVIDER;
    if ('GEMINI_MODEL' in overrides) env.GEMINI_MODEL = overrides.GEMINI_MODEL;
    if (mockFetchImpl) globalThis.fetch = mockFetchImpl;

    try {
        await fn();
    } finally {
        env.GEMINI_API_KEY = prevKey;
        env.AI_PROVIDER = prevProvider;
        env.GEMINI_MODEL = prevModel;
        globalThis.fetch = prevFetch;
        aiDailyQuota.reset();
    }
};

test('AI PROVIDER: Missing GEMINI_API_KEY falls back to mock without network calls', async () => {
    let fetchCalled = false;
    await withMockEnvAndFetch(
        { GEMINI_API_KEY: '', AI_PROVIDER: 'gemini' },
        async () => {
            fetchCalled = true;
            throw new Error('Should not fetch');
        },
        async () => {
            const res = await aiProvider.generateCompletion('Hello AutoBiz');
            assert.strictEqual(fetchCalled, false);
            assert.strictEqual(res.source, 'mock');
            assert.ok(res.content.length > 0);
        }
    );
});

test('AI PROVIDER: HTTP 429 quota exceeded from Gemini falls back gracefully to mock', async () => {
    await withMockEnvAndFetch(
        { GEMINI_API_KEY: 'test-fake-gemini-key-1234', AI_PROVIDER: 'gemini' },
        async () => ({
            ok: false,
            status: 429,
            text: async () => 'Quota exceeded'
        }),
        async () => {
            const res = await aiProvider.generateCompletion('Analyze leads');
            assert.strictEqual(res.source, 'mock');
            assert.ok(res.content);
        }
    );
});

test('AI PROVIDER: Timeout / network failure falls back gracefully to mock', async () => {
    await withMockEnvAndFetch(
        { GEMINI_API_KEY: 'test-fake-gemini-key-1234', AI_PROVIDER: 'gemini' },
        async () => {
            const err = new Error('The operation was aborted due to timeout');
            err.name = 'AbortError';
            throw err;
        },
        async () => {
            const res = await aiProvider.generateCompletion('Summarize tasks');
            assert.strictEqual(res.source, 'mock');
            assert.ok(res.content);
        }
    );
});

test('AI PROVIDER: generateJson strips ```json fences, masks PII, and returns null on bad JSON', async () => {
    let sentBody = '';
    await withMockEnvAndFetch(
        { GEMINI_API_KEY: 'test-fake-gemini-key-1234', AI_PROVIDER: 'gemini', GEMINI_MODEL: 'gemini-2.5-flash' },
        async (url, opts) => {
            sentBody = opts.body;
            assert.ok(String(url).includes('generativelanguage.googleapis.com'));
            assert.strictEqual(opts.headers['x-goog-api-key'], 'test-fake-gemini-key-1234');
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    candidates: [
                        { content: { parts: [{ text: '```json\n{"category":"Sales","ok":true}\n```' }] } }
                    ]
                })
            };
        },
        async () => {
            const parsed = await aiProvider.generateJson(
                'Customer phone +91 98765 43210 email test@example.com wants AC price'
            );
            assert.deepStrictEqual(parsed, { category: 'Sales', ok: true });
            assert.ok(!sentBody.includes('98765 43210'), 'Phone must be masked before sending to Gemini');
            assert.ok(!sentBody.includes('test@example.com'), 'Email must be masked before sending to Gemini');
        }
    );

    // Bad JSON returns null safely
    await withMockEnvAndFetch(
        { GEMINI_API_KEY: 'test-fake-gemini-key-1234', AI_PROVIDER: 'gemini' },
        async () => ({
            ok: true,
            status: 200,
            json: async () => ({
                candidates: [{ content: { parts: [{ text: 'Not valid JSON at all {' }] } }]
            })
        }),
        async () => {
            const bad = await aiProvider.generateJson('Return JSON');
            assert.strictEqual(bad, null);
        }
    );
});

test('AI DAILY LIMIT: Enforces per-workspace daily cap and flags limited: true without throwing', async () => {
    aiDailyQuota.reset();
    let remoteCalls = 0;
    await withMockEnvAndFetch(
        { GEMINI_API_KEY: 'test-fake-gemini-key-1234', AI_PROVIDER: 'gemini' },
        async () => {
            remoteCalls += 1;
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    candidates: [{ content: { parts: [{ text: 'Gemini live answer' }] } }]
                })
            };
        },
        async () => {
            const r1 = await aiProvider.generateCompletion('Q1', { workspaceId: 'ws-quota-1', dailyLimit: 2 });
            const r2 = await aiProvider.generateCompletion('Q2', { workspaceId: 'ws-quota-1', dailyLimit: 2 });
            const r3 = await aiProvider.generateCompletion('Q3', { workspaceId: 'ws-quota-1', dailyLimit: 2 });

            assert.strictEqual(r1.source, 'gemini');
            assert.strictEqual(r2.source, 'gemini');
            assert.strictEqual(r3.source, 'mock');
            assert.strictEqual(r3.limited, true);
            assert.strictEqual(remoteCalls, 2);
        }
    );
});

test('SUGGEST NODES: Drops invalid AI nodes with Zod and falls back to defaults when none valid', async () => {
    await withMockEnvAndFetch(
        { GEMINI_API_KEY: 'test-fake-gemini-key-1234', AI_PROVIDER: 'gemini' },
        async () => ({
            ok: true,
            status: 200,
            json: async () => ({
                candidates: [
                    {
                        content: {
                            parts: [
                                {
                                    text: JSON.stringify({
                                        recommendations: [
                                            { type: 'trigger', actionType: 'webhook', title: 'Store Lead' },
                                            { type: 'action', actionType: 'invalid_hack', title: 'Bad Node' },
                                            { type: 'action', actionType: 'ai_generate', title: 'Draft Reply' }
                                        ]
                                    })
                                }
                            ]
                        }
                    }
                ]
            })
        }),
        async () => {
            const res = await aiService.suggestNodes('Auto reply to storefront leads');
            assert.strictEqual(res.source, 'gemini');
            assert.strictEqual(res.recommendations.length, 2);
            assert.ok(!res.recommendations.some((n) => n.actionType === 'invalid_hack'));
        }
    );

    // Fallback when AI returns only invalid nodes
    await withMockEnvAndFetch(
        { GEMINI_API_KEY: 'test-fake-gemini-key-1234', AI_PROVIDER: 'gemini' },
        async () => ({
            ok: true,
            status: 200,
            json: async () => ({
                candidates: [
                    {
                        content: {
                            parts: [{ text: JSON.stringify({ recommendations: [{ type: 'action', actionType: 'unknown', title: 'Bad' }] }) }]
                        }
                    }
                ]
            })
        }),
        async () => {
            const res = await aiService.suggestNodes('Any goal');
            assert.strictEqual(res.source, 'mock');
            assert.deepStrictEqual(res.recommendations, DEFAULT_NODE_RECOMMENDATIONS);
        }
    );
});

test('ENQUIRY CLASSIFICATION & WORKFLOW ai_generate: Fallback + template interpolation', async () => {
    await withMockEnvAndFetch(
        { GEMINI_API_KEY: '', AI_PROVIDER: 'gemini' },
        null,
        async () => {
            const cls = await classifyEnquiryText('Price enquiry', 'What is the price of Voltas AC?');
            assert.strictEqual(cls.category, 'Sales');

            const fallbackInsights = buildFallbackEnquiryInsights({
                message: 'AC price kitna hai?',
                category: 'Sales',
                customerName: 'Ramesh'
            });
            assert.ok(fallbackInsights.summary.length <= 140);
            assert.ok(fallbackInsights.draftReply.length <= 400);
            assert.ok(fallbackInsights.draftReply.includes('Ramesh'));

            const wfOut = await actionRegistry.run(
                'ai_generate',
                { prompt: 'Summarize enquiry from {{customerName}} for {{product}}' },
                { customerName: 'Priya', product: 'Split AC' }
            );
            assert.ok(wfOut.output.includes('Priya'));
            assert.ok(wfOut.output.includes('Split AC'));
            assert.strictEqual(wfOut.source, 'mock');
        }
    );

    assert.ok(aiPolicy.allowedModels.includes(env.GEMINI_MODEL));
});

test('ENQUIRY INTENT CLASSIFICATION: Fallback distinguishes pre-sale delivery questions from post-order tracking & support', async () => {
    await withMockEnvAndFetch(
        { GEMINI_API_KEY: '', AI_PROVIDER: 'gemini' },
        null,
        async () => {
            const preSale = await classifyEnquiryText(
                'Customer Enquiry',
                'Hi, I am interested in this Oppo reno17. Please share delivery details.'
            );
            assert.strictEqual(preSale.department, 'Sales');
            assert.strictEqual(preSale.category, 'Sales');

            const postOrder = await classifyEnquiryText(
                'Order tracking',
                'Mera order #1042 kab tak deliver hoga?'
            );
            assert.strictEqual(postOrder.department, 'Delivery');
            assert.strictEqual(postOrder.category, 'Delivery');

            const support = await classifyEnquiryText(
                'AC service',
                'AC cooling nahi kar raha technician bhejo'
            );
            assert.strictEqual(support.department, 'Support');
            assert.strictEqual(support.category, 'Support');

            // Direct heuristic verification
            assert.strictEqual(
                classifyEnquiryHeuristic('', 'Hi, I am interested in this Oppo reno17. Please share delivery details.').department,
                'Sales'
            );
        }
    );
});

test('ENQUIRY INTENT CLASSIFICATION: Gemini AI uses temperature 0.1, purchase-stage prompt, and structured department JSON', async () => {
    let capturedBody = null;
    await withMockEnvAndFetch(
        { GEMINI_API_KEY: 'test-fake-gemini-key-1234', AI_PROVIDER: 'gemini', GEMINI_MODEL: 'gemini-2.5-flash' },
        async (_url, opts) => {
            capturedBody = JSON.parse(opts.body);
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    candidates: [
                        {
                            content: {
                                parts: [
                                    {
                                        text: JSON.stringify({
                                            department: 'Sales',
                                            confidence: 0.96,
                                            reason: 'Customer is asking pre-purchase delivery details before buying.',
                                            priority: 'medium',
                                            sentiment: 'positive',
                                            summary: 'Interested in Oppo reno17; wants pre-sale delivery info.',
                                            draftReply: 'Hello! Oppo reno17 is in stock with same-day local delivery.'
                                        })
                                    }
                                ]
                            }
                        }
                    ]
                })
            };
        },
        async () => {
            const res = await classifyEnquiryText(
                'Oppo reno17',
                'Hi, I am interested in this Oppo reno17. Please share delivery details.',
                { productName: 'Oppo reno17' }
            );
            assert.strictEqual(res.department, 'Sales');
            assert.strictEqual(res.category, 'Sales');
            assert.strictEqual(res.confidence, 0.96);
            assert.strictEqual(res.source, 'gemini');
            assert.strictEqual(capturedBody?.generationConfig?.temperature, 0.1);
            const sysText = capturedBody?.systemInstruction?.parts?.[0]?.text || '';
            assert.ok(sysText.includes('CUSTOMER PURCHASE-STAGE INTENT'));
        }
    );
});
