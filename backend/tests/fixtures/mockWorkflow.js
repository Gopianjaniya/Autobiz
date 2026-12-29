export const mockWorkflowFixture = {
    id: 'wf_test_1',
    title: 'Test Workflow',
    nodes: [
        { id: 'n1', type: 'trigger', title: 'Webhook' },
        { id: 'n2', type: 'action', title: 'AI Assistant', actionType: 'ai_generate' }
    ],
    edges: [
        { id: 'e1', source: 'n1', target: 'n2' }
    ]
};