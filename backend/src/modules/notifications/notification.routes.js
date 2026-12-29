import { Router } from 'express';
import { notificationService } from './notification.service.js';
import { authenticate } from '../../middleware/authenticate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

const router = Router();

router.use(authenticate);

router.get('/', asyncHandler(async(req, res) => {
    const notifications = await notificationService.listByUser(req.user._id);
    res.status(200).json({ status: 'success', data: { notifications } });
}));

router.patch('/read-all', asyncHandler(async(req, res) => {
    const result = await notificationService.markAllAsRead(req.user._id);
    res.status(200).json({ status: 'success', data: result });
}));

router.patch('/:id/read', asyncHandler(async(req, res) => {
    const notification = await notificationService.markAsRead(req.params.id, req.user._id);
    res.status(200).json({ status: 'success', data: { notification } });
}));

export default router;
