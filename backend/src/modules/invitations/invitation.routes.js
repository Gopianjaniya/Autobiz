import { Router } from 'express';
import { invitationService } from './invitation.service.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireWorkspace } from '../../middleware/requireWorkspace.js';
import { authorize } from '../../middleware/authorize.js';
import { PERMISSIONS } from '../../security/permissions.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { invitationRateLimiter } from '../../middleware/rateLimiter.js';

const router = Router();

// ==========================================
// Public Invitation Verification & Acceptance
// ==========================================

// 1. Verify invitation token (via query param or URL param)
router.get('/verify', invitationRateLimiter, asyncHandler(async(req, res) => {
    const rawToken = Array.isArray(req.query.token) ? req.query.token[0] : (req.query.token || req.query.code);
    if (typeof rawToken !== 'string' || !rawToken.trim()) {
        return res.status(400).json({ status: 'fail', message: 'Invitation token is required' });
    }
    const details = await invitationService.validateInvitation(rawToken);
    res.status(200).json({ status: 'success', data: details });
}));

router.get('/validate/:token', invitationRateLimiter, asyncHandler(async(req, res) => {
    const details = await invitationService.validateInvitation(req.params.token);
    res.status(200).json({ status: 'success', data: details });
}));

// 2. Accept and Register (New Employee Signup)
router.post('/accept-register', invitationRateLimiter, asyncHandler(async(req, res) => {
    const { token, name, password } = req.body;
    const result = await invitationService.acceptAndRegister({
        rawToken: token,
        name,
        password
    });
    res.status(201).json({ status: 'success', data: result });
}));

// 3. Accept for logged-in user
router.post('/accept', invitationRateLimiter, authenticate, asyncHandler(async(req, res) => {
    const { token } = req.body;
    const result = await invitationService.acceptInvitation(token, req.user._id);
    res.status(200).json({ status: 'success', data: result });
}));

// ==========================================
// Organization / Workspace Protected Endpoints
// ==========================================
router.use(authenticate, requireWorkspace);

// Create invitation (Owner or Admin with WORKSPACE_INVITE permission)
router.post('/', authorize(PERMISSIONS.WORKSPACE_INVITE), asyncHandler(async(req, res) => {
    const invitation = await invitationService.createInvitation({
        workspaceId: req.workspaceId,
        email: req.body.email,
        name: req.body.name || '',
        category: req.body.category || req.body.department || 'Sales',
        role: req.body.role || 'sales',
        permissions: req.body.permissions,
        invitedBy: req.user._id,
        actorRole: req.workspaceRole || req.membership?.role,
        actorPermissions: req.membership?.permissions
    });
    res.status(201).json({ status: 'success', data: { invitation } });
}));

// List invitations for active workspace
router.get('/', authorize(PERMISSIONS.AUDIT_VIEW), asyncHandler(async(req, res) => {
    const invitations = await invitationService.listByWorkspace(req.workspaceId);
    res.status(200).json({ status: 'success', data: { invitations } });
}));

// Resend invitation email & regenerate secure token
router.post('/:id/resend', authorize(PERMISSIONS.WORKSPACE_INVITE), asyncHandler(async(req, res) => {
    const result = await invitationService.resendInvitation({
        workspaceId: req.workspaceId,
        invitationId: req.params.id,
        requestedBy: req.user._id
    });
    res.status(200).json({ status: 'success', data: result });
}));

// Revoke invitation
router.post('/:id/revoke', authorize(PERMISSIONS.WORKSPACE_INVITE), asyncHandler(async(req, res) => {
    const result = await invitationService.revokeInvitation({
        workspaceId: req.workspaceId,
        invitationId: req.params.id
    });
    res.status(200).json({ status: 'success', data: result });
}));

// Generate secure link for WhatsApp copy
router.get('/:id/link', authorize(PERMISSIONS.WORKSPACE_INVITE), asyncHandler(async(req, res) => {
    const result = await invitationService.getInvitationLink({
        workspaceId: req.workspaceId,
        invitationId: req.params.id
    });
    res.status(200).json({ status: 'success', data: result });
}));

export default router;
