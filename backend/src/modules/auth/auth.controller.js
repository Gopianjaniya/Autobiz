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
        const result = await authService.forgotPassword(req.body.email);
        res.status(200).json({
            status: 'success',
            message: result.message
        });
    }),

    resetPassword: asyncHandler(async(req, res) => {
        const result = await authService.resetPassword(req.body.token, req.body.password);
        res.status(200).json({
            status: 'success',
            message: result.message
        });
    }),

    // Email verification is not implemented yet; do not pretend it succeeded.
    verifyEmail: asyncHandler(async(req, res) => {
        res.status(501).json({
            status: 'fail',
            message: 'Email verification is not available. Contact your workspace owner.'
        });
    })
};