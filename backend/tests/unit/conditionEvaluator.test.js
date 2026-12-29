import test from 'node:test';
import assert from 'node:assert';
import { evaluateCondition } from '../../src/engine/conditionEvaluator.js';

test('Condition Evaluator matches equality', () => {
    const result = evaluateCondition({ field: 'status', operator: 'equals', value: 'approved' }, { status: 'approved' });
    assert.strictEqual(result, true);
});

test('Condition Evaluator matches greater than', () => {
    const result = evaluateCondition({ field: 'score', operator: 'greater_than', value: 50 }, { score: 85 });
    assert.strictEqual(result, true);
});