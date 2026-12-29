import mongoose from 'mongoose';
import { Notification } from './notification.model.js';
import { AppError } from '../../utils/AppError.js';

export const notificationService = {
    listByUser: async(userId) => {
        if (!userId) {
            throw new AppError('User context required', 400);
        }
        return await Notification.find({ userId }).sort({ createdAt: -1 });
    },

    markAsRead: async(id, userId) => {
        if (!mongoose.Types.ObjectId.isValid(id)) {
            throw new AppError('Notification not found', 404);
        }
        const updated = await Notification.findOneAndUpdate({ _id: id, userId }, { isRead: true }, { new: true });
        if (!updated) {
            throw new AppError('Notification not found', 404);
        }
        return updated;
    },

    markAllAsRead: async(userId) => {
        if (!userId) {
            throw new AppError('User context required', 400);
        }
        await Notification.updateMany({ userId, isRead: false }, { isRead: true });
        return { success: true };
    }
};
