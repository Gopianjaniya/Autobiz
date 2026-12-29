import mongoose from 'mongoose';

const autoStoryLogSchema = new mongoose.Schema({
    workspaceId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Workspace',
        required: true,
        index: true
    },
    productId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Product',
        default: null
    },
    productName: {
        type: String,
        default: '',
        trim: true
    },
    // instagram | facebook | both
    platform: {
        type: String,
        enum: ['instagram', 'facebook', 'both'],
        default: 'both'
    },
    // success | error | partial
    status: {
        type: String,
        enum: ['success', 'error', 'partial'],
        default: 'success',
        index: true
    },
    message: {
        type: String,
        default: '',
        maxlength: 1000
    },
    imageUrl: {
        type: String,
        default: ''
    },
    details: {
        type: mongoose.Schema.Types.Mixed,
        default: {}
    },
    // auto (cron) | manual (Post Story Now)
    trigger: {
        type: String,
        enum: ['auto', 'manual'],
        default: 'auto'
    },
    postedAt: {
        type: Date,
        default: Date.now
    }
}, {
    timestamps: true
});

// Keep only recent logs per workspace manageable
autoStoryLogSchema.index({ workspaceId: 1, postedAt: -1 });

export const AutoStoryLog = mongoose.model('AutoStoryLog', autoStoryLogSchema);
