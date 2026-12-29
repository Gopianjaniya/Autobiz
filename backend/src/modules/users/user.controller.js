import { asyncHandler } from '../../utils/asyncHandler.js';
import { userService } from './user.service.js';

export const userController = {
    getProfile: asyncHandler(async(req, res) => {
        const user = await userService.getUserProfile(req.user._id || req.user.id);
        res.status(200).json({ status: 'success', data: { user } });
    }),

    updateProfile: asyncHandler(async(req, res) => {
        const user = await userService.updateUserProfile(req.user._id || req.user.id, req.body);
        res.status(200).json({ status: 'success', data: { user } });
    }),

    updateDutyStatus: asyncHandler(async(req, res) => {
        const user = await userService.updateDutyStatus(req.user._id || req.user.id, req.body.dutyStatus);
        res.status(200).json({
            status: 'success',
            data: { user, dutyStatus: user.dutyStatus || 'on_duty' }
        });
    })
};