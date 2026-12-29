import mongoose from 'mongoose';

const webhookEventSchema = new mongoose.Schema({
    workspaceId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Workspace',
        required: true,
        index: true
    },
    event: {
        type: String,
        required: true
    },
    payload: {
        type: mongoose.Schema.Types.Mixed,
        required: true
    },
    headers: {
        type: mongoose.Schema.Types.Mixed
    },
    processed: {
        type: Boolean,
        default: false
    },
    processedAt: Date
}, {
    timestamps: true
});

export const WebhookEvent = mongoose.model('WebhookEvent', webhookEventSchema);