import mongoose from 'mongoose';

const integrationSchema = new mongoose.Schema({
    workspaceId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Workspace',
        required: true,
        index: true
    },
    provider: {
        type: String,
        enum: ['openai', 'slack', 'gmail', 'github', 'hubspot', 'custom_webhook'],
        required: true
    },
    name: {
        type: String,
        required: true
    },
    status: {
        type: String,
        enum: ['connected', 'disconnected', 'error'],
        default: 'connected'
    },
    encryptedCredentials: {
        type: String,
        required: true
    },
    metadata: {
        type: mongoose.Schema.Types.Mixed,
        default: {}
    }
}, {
    timestamps: true
});

export const Integration = mongoose.model('Integration', integrationSchema);