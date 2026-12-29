import test from 'node:test';
import assert from 'node:assert';
import { compileWorkflow } from '../../src/modules/workflows/workflowCompiler.js';

test('Workflow Compiler builds execution graph correctly', () => {
    const workflow = {
        nodes: [
            { id: '1', type: 'trigger', title: 'Start' },
            { id: '2', type: 'action', title: 'Send Email' }
        ],
        edges: [{ id: 'e1', source: '1', target: '2' }]
    };

    const compiled = compileWorkflow(workflow);
    assert.strictEqual(compiled.nodeCount, 2);
    assert.strictEqual(compiled.edgeCount, 1);
    assert.deepStrictEqual(compiled.entryPoints, ['1']);
});