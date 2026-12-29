import mongoose from 'mongoose';

const taskSchema = new mongoose.Schema({
    workspaceId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Workspace',
        required: true,
        index: true
    },
    title: {
        type: String,
        required: true,
        trim: true
    },
    description: String,
    department: {
        type: String,
        enum: ['Sales', 'Support', 'Delivery', 'Operations', 'General', 'Others'],
        default: 'General',
        index: true
    },
    status: {
        type: String,
        enum: ['todo', 'pending', 'in_progress', 'review', 'done', 'completed', 'delivered', 'resolved'],
        default: 'todo'
    },
    priority: {
        type: String,
        enum: ['low', 'medium', 'high', 'urgent'],
        default: 'medium'
    },
    dueDate: Date,
    completedAt: Date,
    assignedTo: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    workflowExecutionId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Execution'
    }
}, {
    timestamps: true
});

export const Task = mongoose.model('Task', taskSchema);