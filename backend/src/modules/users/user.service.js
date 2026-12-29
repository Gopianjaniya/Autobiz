import mongoose from 'mongoose';
import { User } from './user.model.js';
import { AppError } from '../../utils/AppError.js';

export const userService = {
    getUserProfile: async(userId) => {
        if (!mongoose.Types.ObjectId.isValid(userId)) {
            throw new AppError('User not found', 404);
        }
        const user = await User.findById(userId).select('-password');
        if (!user) throw new AppError('User not found', 404);
        return user;
    },

    updateUserProfile: async(userId, updateData) => {
        if (!mongoose.Types.ObjectId.isValid(userId)) {
            throw new AppError('User not found', 404);
        }

        // Prevent updating sensitive authentication and authorization properties
        const { _id, password, role, isEmailVerified, email, createdAt, updatedAt, ...allowedData } = updateData;

        const updated = await User.findByIdAndUpdate(userId, { $set: allowedData }, { new: true, runValidators: true }).select('-password');
        if (!updated) throw new AppError('User not found', 404);
        return updated;
    },

    updateDutyStatus: async(userId, dutyStatus) => {
        if (!mongoose.Types.ObjectId.isValid(userId)) {
            throw new AppError('User not found', 404);
        }
        const normalized = dutyStatus === 'away' ? 'away' : 'on_duty';
        const updated = await User.findByIdAndUpdate(
            userId,
            { $set: { dutyStatus: normalized } },
            { new: true, runValidators: true }
        ).select('-password');
        if (!updated) throw new AppError('User not found', 404);
        return updated;
    }
};
