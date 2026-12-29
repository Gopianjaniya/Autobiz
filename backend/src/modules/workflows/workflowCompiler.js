export const compileWorkflow = (workflow) => {
    const { nodes = [], edges = [] } = workflow;

    const nodeMap = new Map();
    nodes.forEach((n) => nodeMap.set(n.id, {...n, children: [], parents: [] }));

    edges.forEach((edge) => {
        const sourceNode = nodeMap.get(edge.source);
        const targetNode = nodeMap.get(edge.target);

        if (sourceNode && targetNode) {
            sourceNode.children.push({
                targetId: edge.target,
                conditionValue: edge.conditionValue
            });
            targetNode.parents.push(edge.source);
        }
    });

    const roots = Array.from(nodeMap.values()).filter((n) => n.parents.length === 0);

    return {
        compiledAt: new Date().toISOString(),
        nodeCount: nodes.length,
        edgeCount: edges.length,
        entryPoints: roots.map((r) => r.id),
        graph: Object.fromEntries(nodeMap)
    };
};