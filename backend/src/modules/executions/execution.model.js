import mongoose from 'mongoose';

const executionStepSchema = new mongoose.Schema({
    nodeId: { type: String, required: true },
    nodeTitle: String,
    status: {
        type: String,
        enum: ['pending', 'running', 'completed', 'failed', 'skipped'],
        default: 'pending'
    },
    input: mongoose.Schema.Types.Mixed,
    output: mongoose.Schema.Types.Mixed,
    error: String,
    startedAt: Date,
    completedAt: Date,
    durationMs: Number
}, { _id: false });

const executionSchema = new mongoose.Schema({
    workspaceId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Workspace',
        required: true,
        index: true
    },
    workflowId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Workflow',
        required: true,
        index: true
    },
    triggerType: {
        type: String,
        default: 'manual'
    },
    status: {
        type: String,
        enum: ['queued', 'running', 'completed', 'failed', 'cancelled'],
        default: 'queued',
        index: true
    },
    steps: [executionStepSchema],
    context: {
        type: mongoose.Schema.Types.Mixed,
        default: {}
    },
    error: String,
    startedAt: Date,
    completedAt: Date,
    durationMs: Number
}, {
    timestamps: true
});

export const Execution = mongoose.model('Execution', executionSchema);