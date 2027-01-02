import mongoose from 'mongoose';

const workspaceSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    slug: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    ownerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    plan: {
        type: String,
        enum: ['free', 'pro', 'enterprise'],
        default: 'pro'
    },
    settings: {
        aiModel: { type: String, default: 'gpt-4o' },
        executionLimitPerDay: { type: Number, default: 5000 },
        retentionDays: { type: Number, default: 30 }
    },
    // AI daily briefing cache (regenerated once per day or on manual refresh)
    briefingCache: {
        date: { type: String, default: '' },      // YYYY-MM-DD
        briefing: { type: String, default: '' },
        highlights: { type: mongoose.Schema.Types.Mixed, default: [] },
        source: { type: String, default: '' },
        generatedAt: { type: Date, default: null }
    },
    // Public Storefront settings (Task: Mobile Product Catalog)
    storeSettings: {
        storeEnabled: { type: Boolean, default: true },
        tagline: { type: String, default: '', maxlength: 160 },
        location: { type: String, default: '', maxlength: 120 },
        logoUrl: { type: String, default: '' },
        whatsappNumber: { type: String, default: '' }, // with country code, e.g. +919876543210
        // Meta Cloud API phone_number_id mapped to this workspace (for tenant isolation of webhooks)
        whatsappPhoneNumberId: { type: String, default: '' }
    },
    // Instagram & Facebook 24-Hour Auto-Story Scheduler settings
    autoStorySettings: {
        enabled: { type: Boolean, default: false },
        postHour: { type: Number, default: 10, min: 0, max: 23 }, // 24h format, 10 => 10:00 AM
        postToInstagram: { type: Boolean, default: true },
        postToFacebook: { type: Boolean, default: true },
        metaCredentials: {
            facebookPageId: { type: String, default: '' },
            instagramBusinessAccountId: { type: String, default: '' },
            // Long-lived page access token stored AES-256 encrypted via credentialVault
            encryptedPageAccessToken: { type: String, default: '' },
            status: { type: String, enum: ['not_connected', 'connected', 'error'], default: 'not_connected' },
            connectedPageName: { type: String, default: '' },
            lastTestedAt: { type: Date, default: null }
        },
    }
}, {
    timestamps: true
});

export const Workspace = mongoose.model('Workspace', workspaceSchema);