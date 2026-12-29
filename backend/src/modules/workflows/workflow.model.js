import mongoose from 'mongoose';

const nodeSchema = new mongoose.Schema({
    id: { type: String, required: true },
    type: {
        type: String,
        enum: ['trigger', 'condition', 'action'],
        required: true
    },
    title: { type: String, required: true },
    actionType: { type: String, default: 'custom' },
    config: { type: mongoose.Schema.Types.Mixed, default: {} },
    position: {
        x: { type: Number, default: 0 },
        y: { type: Number, default: 0 }
    }
}, { _id: false });

const edgeSchema = new mongoose.Schema({
    id: { type: String, required: true },
    source: { type: String, required: true },
    target: { type: String, required: true },
    label: { type: String, default: '' },
    conditionValue: { type: mongoose.Schema.Types.Mixed }
}, { _id: false });

const workflowSchema = new mongoose.Schema({
    workspaceId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Workspace',
        required: true,
        index: true
    },
    title: {
        type: String,
        required: true,
        trim: true
    },
    description: {
        type: String,
        default: ''
    },
    status: {
        type: String,
        enum: ['draft', 'active', 'paused', 'archived'],
        default: 'draft'
    },
    nodes: [nodeSchema],
    edges: [edgeSchema],
    compiledGraph: {
        type: mongoose.Schema.Types.Mixed,
        default: null
    },
    version: {
        type: Number,
        default: 1
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }
}, {
    timestamps: true
});

export const Workflow = mongoose.model('Workflow', workflowSchema);