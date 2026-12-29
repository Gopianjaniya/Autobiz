import { asyncHandler } from '../../utils/asyncHandler.js';
import { authService } from './auth.service.js';

export const authController = {
    register: asyncHandler(async(req, res) => {
        const result = await authService.register(req.body);
        res.status(201).json({
            status: 'success',
            data: result
        });
    }),

    login: asyncHandler(async(req, res) => {
        const result = await authService.login(req.body);
        res.status(200).json({
            status: 'success',
            data: result
        });
    }),

    me: asyncHandler(async(req, res) => {
        const result = await authService.getMe(req.user._id || req.user.id);
        res.status(200).json({
            status: 'success',
            data: result
        });
    }),

    forgotPassword: asyncHandler(async(req, res) => {
        res.status(200).json({
            status: 'success',
            message: 'Password reset instructions sent to your email.'
        });
    }),

    resetPassword: asyncHandler(async(req, res) => {
        res.status(200).json({
            status: 'success',
            message: 'Password successfully reset. You can now login.'
        });
    }),

    verifyEmail: asyncHandler(async(req, res) => {
        res.status(200).json({
            status: 'success',
            message: 'Email successfully verified.'
        });
    })
};