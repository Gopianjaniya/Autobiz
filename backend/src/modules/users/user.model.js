import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Name is required'],
        trim: true
    },
    email: {
        type: String,
        required: [true, 'Email is required'],
        unique: true,
        lowercase: true,
        trim: true
    },
    phone: {
        type: String,
        trim: true,
        default: ''
    },
    password: {
        type: String,
        required: [true, 'Password is required'],
        select: false
    },
    avatar: {
        type: String,
        default: ''
    },
    role: {
        type: String,
        enum: ['owner', 'admin', 'editor', 'member', 'viewer', 'employee', 'sales', 'support', 'delivery'],
        default: 'owner'
    },
    status: {
        type: String,
        enum: ['active', 'inactive'],
        default: 'active',
        index: true
    },
    dutyStatus: {
        type: String,
        enum: ['on_duty', 'away'],
        default: 'on_duty',
        index: true
    },
    isEmailVerified: {
        type: Boolean,
        default: false
    },
    verificationToken: String,
    passwordResetToken: String,
    passwordResetExpires: Date,
    preferences: {
        theme: { type: String, default: 'dark' },
        notifications: { type: Boolean, default: true }
    }
}, {
    timestamps: true
});

export const User = mongoose.model('User', userSchema);