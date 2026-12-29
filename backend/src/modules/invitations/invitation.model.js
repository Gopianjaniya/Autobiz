import mongoose from 'mongoose';
import crypto from 'crypto';

export const hashInvitationToken = (token) => {
    return crypto.createHash('sha256').update(String(token)).digest('hex');
};

const invitationSchema = new mongoose.Schema({
    workspaceId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Workspace',
        required: true,
        index: true
    },
    name: {
        type: String,
        default: ''
    },
    email: {
        type: String,
        required: true,
        lowercase: true,
        trim: true,
        index: true
    },
    category: {
        type: String,
        enum: ['Sales', 'Support', 'Delivery', 'Operations', 'Others', 'General'],
        default: 'Sales'
    },
    department: {
        type: String,
        default: 'Sales'
    },
    role: {
        type: String,
        enum: ['owner', 'admin', 'editor', 'viewer', 'member', 'sales', 'support', 'delivery'],
        default: 'sales'
    },
    permissions: [{
        type: String
    }],
    tokenHash: {
        type: String,
        required: true,
        unique: true,
        index: true
    },
    // Backwards compatibility field for legacy tests/records
    token: {
        type: String,
        select: false
    },
    status: {
        type: String,
        enum: ['pending', 'accepted', 'declined', 'expired', 'revoked'],
        default: 'pending',
        index: true
    },
    invitedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    acceptedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    acceptedAt: {
        type: Date
    },
    expiresAt: {
        type: Date,
        required: true,
        index: true
    }
}, {
    timestamps: true
});

// Middleware to transparently intercept queries by raw token
invitationSchema.pre(['find', 'findOne', 'findOneAndUpdate', 'countDocuments'], function() {
    const filter = this.getFilter();
    if (filter && filter.token && !filter.tokenHash) {
        const hashed = hashInvitationToken(filter.token);
        const raw = filter.token;
        delete filter.token;
        filter.$or = [{ tokenHash: hashed }, { token: raw }];
    }
});

export const Invitation = mongoose.model('Invitation', invitationSchema);
