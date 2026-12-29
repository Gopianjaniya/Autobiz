import mongoose from 'mongoose';
import { Execution } from './execution.model.js';
import { Workflow } from '../workflows/workflow.model.js';
import { workflowQueue } from '../../queues/workflow.queue.js';
import { AppError } from '../../utils/AppError.js';

export const executionService = {
    triggerExecution: async(workspaceId, workflowId, triggerType = 'manual', inputData = {}) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }
        if (!mongoose.Types.ObjectId.isValid(workflowId)) {
            throw new AppError('Workflow not found', 404);
        }

        const workflow = await Workflow.findOne({ _id: workflowId, workspaceId });
        if (!workflow) {
            throw new AppError('Workflow not found in this workspace', 404);
        }

        const executionDoc = await Execution.create({
            workspaceId,
            workflowId: workflow._id,
            triggerType,
            status: 'queued',
            context: inputData,
            steps: (workflow.nodes || []).map((n) => ({
                nodeId: n.id,
                nodeTitle: n.title,
                status: 'pending'
            }))
        });

        // Queue worker job
        await workflowQueue.add({
            executionId: executionDoc._id.toString(),
            workflowId: workflow._id.toString(),
            workflowData: workflow,
            context: inputData
        });

        return executionDoc;
    },

    listByWorkspace: async(workspaceId) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }
        return await Execution.find({ workspaceId }).sort({ createdAt: -1 }).limit(50);
    },

    getById: async(id, workspaceId) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }
        if (!mongoose.Types.ObjectId.isValid(id)) {
            throw new AppError('Execution record not found', 404);
        }

        const exec = await Execution.findOne({ _id: id, workspaceId });
        if (!exec) {
            throw new AppError('Execution record not found', 404);
        }
        return exec;
    }
};
