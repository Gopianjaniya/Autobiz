import mongoose from 'mongoose';
import { Workflow } from './workflow.model.js';
import { compileWorkflow } from './workflowCompiler.js';
import { AppError } from '../../utils/AppError.js';

export const workflowService = {
    create: async(workspaceId, userId, data) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }

        const nodes = data.nodes || [
            { id: 'node_1', type: 'trigger', title: 'Webhook Trigger', actionType: 'webhook', position: { x: 100, y: 150 } },
            { id: 'node_2', type: 'action', title: 'AI Sentiment Analyzer', actionType: 'ai_generate', position: { x: 380, y: 150 } }
        ];
        const edges = data.edges || [
            { id: 'edge_1_2', source: 'node_1', target: 'node_2' }
        ];

        const compiledGraph = compileWorkflow({ nodes, edges });

        const workflow = await Workflow.create({
            workspaceId,
            createdBy: userId,
            title: data.title,
            description: data.description || '',
            status: data.status || 'draft',
            nodes,
            edges,
            compiledGraph
        });

        return workflow;
    },

    listByWorkspace: async(workspaceId) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }
        return await Workflow.find({ workspaceId }).sort({ updatedAt: -1 });
    },

    getById: async(id, workspaceId) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }
        if (!mongoose.Types.ObjectId.isValid(id)) {
            throw new AppError('Workflow not found', 404);
        }

        const workflow = await Workflow.findOne({ _id: id, workspaceId });
        if (!workflow) {
            throw new AppError('Workflow not found', 404);
        }
        return workflow;
    },

    update: async(id, workspaceId, data) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }
        if (!mongoose.Types.ObjectId.isValid(id)) {
            throw new AppError('Workflow not found', 404);
        }

        // Prevent modification of tenant and immutable identity fields
        const { _id, workspaceId: _ws, createdBy, createdAt, updatedAt, ...allowedData } = data;

        const current = await Workflow.findOne({ _id: id, workspaceId });
        if (!current) {
            throw new AppError('Workflow not found', 404);
        }

        const updatePayload = {};
        if (allowedData.title !== undefined) updatePayload.title = allowedData.title;
        if (allowedData.description !== undefined) updatePayload.description = allowedData.description;
        if (allowedData.status !== undefined) updatePayload.status = allowedData.status;

        if (allowedData.nodes !== undefined || allowedData.edges !== undefined) {
            const nodes = allowedData.nodes || current.nodes;
            const edges = allowedData.edges || current.edges;
            updatePayload.nodes = nodes;
            updatePayload.edges = edges;
            updatePayload.compiledGraph = compileWorkflow({ nodes, edges });
            updatePayload.version = (current.version || 1) + 1;
        }

        const updated = await Workflow.findOneAndUpdate(
            { _id: id, workspaceId },
            { $set: updatePayload },
            { new: true, runValidators: true }
        );

        if (!updated) {
            throw new AppError('Workflow not found', 404);
        }

        return updated;
    },

    delete: async(id, workspaceId) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }
        if (!mongoose.Types.ObjectId.isValid(id)) {
            throw new AppError('Workflow not found', 404);
        }

        const deleted = await Workflow.findOneAndDelete({ _id: id, workspaceId });
        if (!deleted) {
            throw new AppError('Workflow not found', 404);
        }
        return true;
    }
};
