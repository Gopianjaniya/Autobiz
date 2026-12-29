import mongoose from 'mongoose';

const membershipSchema = new mongoose.Schema({
    workspaceId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Workspace',
        required: true,
        index: true
    },
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    role: {
        type: String,
        enum: ['owner', 'admin', 'editor', 'member', 'viewer', 'sales', 'support', 'delivery', 'employee', 'manager'],
        default: 'member'
    },
    category: {
        type: String,
        enum: ['Sales', 'Support', 'Delivery', 'Operations', 'General', 'Others'],
        default: 'General'
    },
    permissions: [{
        type: String
    }],
    membershipStatus: {
        type: String,
        enum: ['active', 'suspended', 'revoked'],
        default: 'active'
    }
}, {
    timestamps: true
});

membershipSchema.index({ workspaceId: 1, userId: 1 }, { unique: true });

export const Membership = mongoose.model('Membership', membershipSchema);
