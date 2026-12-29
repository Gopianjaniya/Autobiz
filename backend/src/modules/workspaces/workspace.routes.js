import { Router } from 'express';
import { workspaceController } from './workspace.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { validate } from '../../middleware/validate.js';
import { createWorkspaceSchema, updateWorkspaceSchema } from './workspace.validation.js';

const router = Router();

// Public: Company overview for QR scan / Join link
router.get('/public/:slug', workspaceController.getPublicInfo);

router.use(authenticate);

// Join requests for employees
router.post('/:slugOrId/join-requests', workspaceController.submitJoinRequest);
router.get('/:slugOrId/my-join-request', workspaceController.getMyJoinRequest);

// Owner/Admin join requests management
router.get('/:id/join-requests', workspaceController.listJoinRequests);
router.post('/:id/join-requests/:requestId/approve', workspaceController.approveJoinRequest);
router.post('/:id/join-requests/:requestId/reject', workspaceController.rejectJoinRequest);

router.route('/')
    .get(workspaceController.getAll)
    .post(validate(createWorkspaceSchema), workspaceController.create);

router.route('/:id')
    .get(workspaceController.getById)
    .patch(validate(updateWorkspaceSchema), workspaceController.update);

router.get('/:id/members', workspaceController.getMembers);

export default router;