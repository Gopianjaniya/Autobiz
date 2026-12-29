import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';

let connectPromise = null;
let reconnectTimer = null;
let listenersAttached = false;
let reconnectAttempt = 0;

function resolveMongoUriCandidates() {
    const primary = env.MONGODB_URI;
    const candidates = [primary];
    if (typeof primary === 'string' && primary.includes('mongodb://localhost')) {
        candidates.push(primary.replace('mongodb://localhost', 'mongodb://127.0.0.1'));
    }
    return candidates;
}

function attachConnectionListeners() {
    if (listenersAttached) return;
    listenersAttached = true;

    mongoose.connection.on('connected', () => {
        reconnectAttempt = 0;
        if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
        }
        logger.info(`MongoDB connected: ${mongoose.connection.host}`);
    });

    mongoose.connection.on('disconnected', () => {
        logger.warn('MongoDB disconnected. Scheduling automatic reconnect...');
        scheduleReconnect();
    });

    mongoose.connection.on('error', (err) => {
        logger.warn(`MongoDB connection error: ${err.message}`);
    });
}

function scheduleReconnect() {
    if (env.NODE_ENV === 'test') return;
    if (reconnectTimer || mongoose.connection.readyState === 1 || mongoose.connection.readyState === 2) {
        return;
    }
    const delayMs = Math.min(15000, 2000 * Math.pow(1.5, reconnectAttempt));
    reconnectAttempt += 1;
    reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connectDatabase().catch(() => {});
    }, delayMs);
    if (typeof reconnectTimer.unref === 'function') {
        reconnectTimer.unref();
    }
}

export const connectDatabase = async() => {
    if (mongoose.connection.readyState === 1) {
        return mongoose.connection;
    }
    if (connectPromise) {
        return connectPromise;
    }

    attachConnectionListeners();

    connectPromise = (async() => {
        const candidates = resolveMongoUriCandidates();
        let lastError = null;

        for (const uri of candidates) {
            try {
                const conn = await mongoose.connect(uri, {
                    serverSelectionTimeoutMS: 8000,
                    connectTimeoutMS: 8000,
                    family: 4,
                    autoIndex: env.NODE_ENV !== 'production'
                });
                reconnectAttempt = 0;
                return conn.connection;
            } catch (error) {
                lastError = error;
            }
        }

        logger.warn(`MongoDB connection failed (${lastError?.message || 'unknown error'}). Will retry automatically.`);
        scheduleReconnect();
        return null;
    })().finally(() => {
        connectPromise = null;
    });

    return connectPromise;
};

export const ensureDatabaseConnection = async() => {
    if (mongoose.connection.readyState === 1) return true;
    const conn = await connectDatabase();
    return Boolean(conn && mongoose.connection.readyState === 1);
};

export const getDatabaseStatus = () => {
    return mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
};
