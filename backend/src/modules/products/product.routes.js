import { Router } from 'express';
import { productController } from './product.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireWorkspace } from '../../middleware/requireWorkspace.js';
import { authorize } from '../../middleware/authorize.js';
import { PERMISSIONS } from '../../security/permissions.js';
import { validate } from '../../middleware/validate.js';
import { uploadImage } from '../../middleware/uploadImage.js';
import {
    createProductSchema,
    updateProductSchema,
    productIdParamsSchema,
    aiDescribeProductSchema
} from './product.validation.js';

const router = Router();

// All product catalog management routes require workspace auth
router.use(authenticate, requireWorkspace);

router.get('/', authorize(PERMISSIONS.ENQUIRY_MANAGE), productController.list);
router.post('/', authorize(PERMISSIONS.ENQUIRY_MANAGE), uploadImage, validate(createProductSchema), productController.create);
router.post('/ai-describe', authorize(PERMISSIONS.ENQUIRY_MANAGE), validate(aiDescribeProductSchema), productController.aiDescribe);
router.post('/ai-analyze-image', authorize(PERMISSIONS.ENQUIRY_MANAGE), uploadImage, productController.analyzeImage);
router.get('/:id', authorize(PERMISSIONS.ENQUIRY_MANAGE), validate(productIdParamsSchema), productController.getById);
router.patch('/:id', authorize(PERMISSIONS.ENQUIRY_MANAGE), uploadImage, validate({ ...updateProductSchema, params: productIdParamsSchema.params }), productController.update);
router.delete('/:id', authorize(PERMISSIONS.ENQUIRY_MANAGE), validate(productIdParamsSchema), productController.remove);

export default router;
