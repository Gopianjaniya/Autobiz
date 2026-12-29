import mongoose from 'mongoose';

const chatMessageSchema = new mongoose.Schema({
    workspaceId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Workspace',
        required: true,
        index: true
    },
    enquiryId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Enquiry',
        required: true,
        index: true
    },
    department: {
        type: String,
        enum: ['Sales', 'Delivery', 'Support', 'Operations'],
        required: true,
        default: 'Operations',
        index: true
    },
    assignedStaffId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null,
        index: true
    },
    customerPhone: {
        type: String,
        required: true,
        trim: true,
        index: true
    },
    senderType: {
        type: String,
        enum: ['customer', 'staff', 'system'],
        required: true
    },
    senderStaffId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null
    },
    senderStaffName: {
        type: String,
        default: '',
        trim: true
    },
    text: {
        type: String,
        required: true,
        trim: true,
        maxlength: 4096
    },
    waMessageId: {
        type: String,
        default: '',
        trim: true
    },
    status: {
        type: String,
        enum: ['sent', 'delivered', 'read', 'failed'],
        default: 'sent'
    },
    isReadByStaff: {
        type: Boolean,
        default: false
    },
    isReadByOwner: {
        type: Boolean,
        default: false
    }
}, {
    timestamps: true
});

chatMessageSchema.index({ workspaceId: 1, enquiryId: 1, createdAt: 1 });
chatMessageSchema.index({ workspaceId: 1, department: 1, assignedStaffId: 1, createdAt: -1 });
chatMessageSchema.index({ waMessageId: 1 }, { sparse: true });

export const ChatMessage = mongoose.model('ChatMessage', chatMessageSchema);
