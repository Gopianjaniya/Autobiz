import { actionRegistry } from './actionRegistry.js';
import { evaluateCondition } from './conditionEvaluator.js';
import { logger } from '../config/logger.js';

export class WorkflowEngine {
  async execute(workflow, initialContext = {}) {
    logger.info(`Starting execution of workflow: ${workflow.title} (${workflow._id || workflow.id})`);
    const context = { ...initialContext };
    const stepResults = [];
    const startTime = Date.now();

    const nodes = workflow.nodes || [];
    const edges = workflow.edges || [];

    // Find trigger node or first node
    const triggerNode = nodes.find((n) => n.type === 'trigger') || nodes[0];
    if (!triggerNode) {
      return {
        status: 'failed',
        error: 'No executable nodes found in workflow',
        steps: stepResults,
        durationMs: 0
      };
    }

    let currentNodeId = triggerNode.id;
    const visited = new Set();

    while (currentNodeId) {
      if (visited.has(currentNodeId)) {
        logger.warn(`Circular dependency detected at node ${currentNodeId}`);
        break;
      }
      visited.add(currentNodeId);

      const node = nodes.find((n) => n.id === currentNodeId);
      if (!node) break;

      const stepStart = Date.now();
      const stepRecord = {
        nodeId: node.id,
        nodeTitle: node.title,
        status: 'running',
        input: { ...context },
        startedAt: new Date()
      };

      try {
        let output = null;

        if (node.type === 'trigger') {
          output = { triggered: true, time: new Date() };
        } else if (node.type === 'condition') {
          const matched = evaluateCondition(node.config, context);
          output = { conditionMatched: matched };
          context[`node_${node.id}`] = output;
        } else if (node.type === 'action') {
          output = await actionRegistry.run(node.actionType || 'ai_generate', node.config, context);
          context[`node_${node.id}`] = output;
        }

        stepRecord.status = 'completed';
        stepRecord.output = output;
        stepRecord.completedAt = new Date();
        stepRecord.durationMs = Date.now() - stepStart;
      } catch (err) {
        stepRecord.status = 'failed';
        stepRecord.error = err.message;
        stepRecord.completedAt = new Date();
        stepRecord.durationMs = Date.now() - stepStart;
        stepResults.push(stepRecord);

        return {
          status: 'failed',
          error: err.message,
          steps: stepResults,
          durationMs: Date.now() - startTime,
          context
        };
      }

      stepResults.push(stepRecord);

      // Determine next node
      const outgoingEdges = edges.filter((e) => e.source === currentNodeId);
      if (outgoingEdges.length === 0) {
        break;
      }

      if (node.type === 'condition') {
        const condResult = stepRecord.output?.conditionMatched;
        const matchingEdge = outgoingEdges.find(
          (e) => String(e.conditionValue) === String(condResult) || (condResult && e.label?.toLowerCase() === 'true')
        );
        currentNodeId = matchingEdge ? matchingEdge.target : outgoingEdges[0]?.target;
      } else {
        currentNodeId = outgoingEdges[0].target;
      }
    }

    return {
      status: 'completed',
      steps: stepResults,
      durationMs: Date.now() - startTime,
      context
    };
  }
}

export const workflowEngine = new WorkflowEngine();
