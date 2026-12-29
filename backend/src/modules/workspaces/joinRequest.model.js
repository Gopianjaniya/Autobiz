import mongoose from 'mongoose';

const joinRequestSchema = new mongoose.Schema({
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
    name: {
        type: String,
        required: true,
        trim: true
    },
    email: {
        type: String,
        required: true,
        lowercase: true,
        trim: true,
        index: true
    },
    phone: {
        type: String,
        trim: true,
        default: ''
    },
    requestedCategory: {
        type: String,
        enum: ['Sales', 'Support', 'Delivery', 'Operations', 'General'],
        default: 'Sales'
    },
    note: {
        type: String,
        default: '',
        trim: true
    },
    status: {
        type: String,
        enum: ['pending', 'approved', 'rejected'],
        default: 'pending',
        index: true
    },
    assignedRole: {
        type: String,
        enum: ['sales', 'support', 'delivery', 'member', 'editor', 'viewer', 'admin', 'owner', 'employee', 'manager'],
        default: 'sales'
    },
    assignedCategory: {
        type: String,
        default: 'Sales'
    },
    assignedPermissions: [{
        type: String
    }],
    rejectionReason: {
        type: String,
        default: ''
    },
    reviewedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    reviewedAt: {
        type: Date
    }
}, {
    timestamps: true
});

joinRequestSchema.index({ workspaceId: 1, userId: 1 });

export const JoinRequest = mongoose.model('JoinRequest', joinRequestSchema);