import mongoose from 'mongoose';
import crypto from 'crypto';

export const hashInvitationToken = (token) => {
    return crypto.createHash('sha256').update(String(token)).digest('hex');
};

// Invitation tokens are opaque random hex strings (16-256 chars), never query operators
const TOKEN_PATTERN = /^[a-f0-9]{16,256}$/i;

export const isValidInvitationToken = (token) => {
    return typeof token === 'string' && TOKEN_PATTERN.test(token);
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

// No middleware: every lookup must use an explicitly hashed tokenHash string.
// The raw token is never stored, so legacy { token: ... } queries cannot resolve anything.

export const Invitation = mongoose.model('Invitation', invitationSchema);
