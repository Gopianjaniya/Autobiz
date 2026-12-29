import mongoose from 'mongoose';

const enquiryNoteSchema = new mongoose.Schema({
    text: {
        type: String,
        required: true,
        maxlength: 2000
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null
    },
    authorName: {
        type: String,
        default: 'System / Team Member'
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
}, { _id: true });

const enquirySchema = new mongoose.Schema({
    workspaceId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Workspace',
        required: true,
        index: true
    },
    name: {
        type: String,
        required: [true, 'Customer name is required'],
        trim: true,
        maxlength: 120
    },
    email: {
        type: String,
        required: [true, 'Customer email is required'],
        trim: true,
        lowercase: true,
        maxlength: 255
    },
    phone: {
        type: String,
        trim: true,
        default: ''
    },
    company: {
        type: String,
        trim: true,
        default: ''
    },
    subject: {
        type: String,
        trim: true,
        default: 'Customer Enquiry',
        maxlength: 250
    },
    message: {
        type: String,
        required: [true, 'Message content is required'],
        maxlength: 5000
    },
    source: {
        type: String,
        enum: ['manual', 'website', 'email', 'whatsapp', 'webhook'],
        default: 'manual',
        index: true
    },
    category: {
        type: String,
        enum: ['Sales', 'Support', 'Delivery', 'Operations', 'Others', 'General'],
        default: 'Others',
        index: true
    },
    department: {
        type: String,
        enum: ['Sales', 'Support', 'Delivery', 'Operations'],
        default: 'Operations',
        index: true
    },
    classificationStatus: {
        type: String,
        enum: ['pending', 'classified', 'unclassified', 'needs_review'],
        default: 'pending',
        index: true
    },
    confidenceScore: {
        type: Number,
        min: 0,
        max: 1,
        default: 0.85
    },
    status: {
        type: String,
        enum: ['new', 'in_progress', 'resolved', 'completed', 'delivered', 'closed', 'reopened'],
        default: 'new',
        index: true
    },
    priority: {
        type: String,
        enum: ['low', 'medium', 'high', 'urgent'],
        default: 'medium',
        index: true
    },
    assignedTo: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null,
        index: true
    },
    isAutomated: {
        type: Boolean,
        default: false,
        index: true
    },
    executionId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Execution',
        default: null
    },
    taskId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Task',
        default: null
    },
    notes: [enquiryNoteSchema],
    aiSummary: {
        type: String,
        default: ''
    },
    aiSentiment: {
        type: String,
        enum: ['positive', 'neutral', 'negative', ''],
        default: ''
    },
    aiDraftReply: {
        type: String,
        default: ''
    },
    // AI Lead Score: 0-100 (hot lead detector) + short human-readable reason
    leadScore: {
        type: Number,
        min: 0,
        max: 100,
        default: null,
        index: true
    },
    leadScoreReason: {
        type: String,
        default: '',
        maxlength: 240
    },
    leadScoredAt: {
        type: Date,
        default: null
    },
    metadata: {
        type: mongoose.Schema.Types.Mixed,
        default: {}
    },
    resolvedAt: Date,
    closedAt: Date
}, {
    timestamps: true
});

// Production compound indexes for fast tenant queries
enquirySchema.index({ workspaceId: 1, createdAt: -1 });
enquirySchema.index({ workspaceId: 1, status: 1, createdAt: -1 });
enquirySchema.index({ workspaceId: 1, category: 1 });
enquirySchema.index({ workspaceId: 1, source: 1 });
enquirySchema.index({ workspaceId: 1, leadScore: -1 });

export const Enquiry = mongoose.model('Enquiry', enquirySchema);
