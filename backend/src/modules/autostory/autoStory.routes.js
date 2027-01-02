import { Router } from 'express';
import { autoStoryController } from './autoStory.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireWorkspace } from '../../middleware/requireWorkspace.js';
import { authorize } from '../../middleware/authorize.js';
import { PERMISSIONS } from '../../security/permissions.js';

const router = Router();

router.use(authenticate, requireWorkspace);

router.get('/settings', authorize(PERMISSIONS.SETTINGS_MANAGE), autoStoryController.getSettings);
router.patch('/settings', authorize(PERMISSIONS.SETTINGS_MANAGE), autoStoryController.updateSettings);
router.post('/meta-credentials', authorize(PERMISSIONS.SETTINGS_MANAGE), autoStoryController.saveMetaCredentials);
router.post('/test-connection', authorize(PERMISSIONS.SETTINGS_MANAGE), autoStoryController.testConnection);
router.get('/rotation', authorize(PERMISSIONS.SOCIAL_PUBLISH), autoStoryController.getRotationPreview);
router.post('/post-now', authorize(PERMISSIONS.SOCIAL_PUBLISH), autoStoryController.postStoryNow);
router.get('/logs', authorize(PERMISSIONS.SOCIAL_PUBLISH), autoStoryController.getLogs);

export default router;
