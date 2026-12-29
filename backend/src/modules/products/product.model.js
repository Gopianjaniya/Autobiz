import mongoose from 'mongoose';

const productSchema = new mongoose.Schema({
    workspaceId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Workspace',
        required: true,
        index: true
    },
    name: {
        type: String,
        required: [true, 'Product name is required'],
        trim: true,
        maxlength: 160
    },
    description: {
        type: String,
        trim: true,
        default: '',
        maxlength: 1000
    },
    price: {
        type: Number,
        required: [true, 'Product price is required'],
        min: 0
    },
    currency: {
        type: String,
        default: 'INR',
        uppercase: true,
        trim: true,
        maxlength: 5
    },
    category: {
        type: String,
        default: 'General',
        trim: true,
        maxlength: 80,
        index: true
    },
    imageUrl: {
        type: String,
        default: '',
        trim: true
    },
    imagePublicId: {
        type: String,
        default: '',
        trim: true
    },
    storyImageUrl: {
        type: String,
        default: '',
        trim: true
    },
    storyImageGeneratedAt: {
        type: Date,
        default: null
    },
    reelVideoUrl: {
        type: String,
        default: '',
        trim: true
    },
    reelVideoGeneratedAt: {
        type: Date,
        default: null
    },
    lastIgStoryId: {
        type: String,
        default: '',
        trim: true,
        index: true
    },
    lastIgReelId: {
        type: String,
        default: '',
        trim: true,
        index: true
    },
    // in_stock | out_of_stock | preorder
    stockStatus: {
        type: String,
        enum: ['in_stock', 'out_of_stock', 'preorder'],
        default: 'in_stock',
        index: true
    },
    // Show on the public storefront catalog
    isAvailable: {
        type: Boolean,
        default: true,
        index: true
    },
    isActive: {
        type: Boolean,
        default: true,
        index: true
    },
    // Auto-story rotation control (Task: Instagram & Facebook Auto-Story)
    includeInAutoStory: {
        type: Boolean,
        default: true,
        index: true
    },
    lastStoryPostedAt: {
        type: Date,
        default: null
    }
}, {
    timestamps: true
});

// Rotation query: oldest posted first so every product rotates every 24h
productSchema.index({ workspaceId: 1, includeInAutoStory: 1, lastStoryPostedAt: 1 });
// Storefront filters
productSchema.index({ workspaceId: 1, isActive: 1, isAvailable: 1 });

export const Product = mongoose.model('Product', productSchema);
