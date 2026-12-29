import mongoose from 'mongoose';

const triggerSchema = new mongoose.Schema({
    workspaceId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Workspace',
        required: true,
        index: true
    },
    workflowId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Workflow',
        required: true
    },
    type: {
        type: String,
        enum: ['webhook', 'schedule', 'event', 'manual'],
        required: true
    },
    config: {
        cron: String,
        eventType: String,
        webhookEndpoint: String,
        secret: String
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true
});

export const Trigger = mongoose.model('Trigger', triggerSchema);