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

router.get('/', authorize(PERMISSIONS.PRODUCT_VIEW), productController.list);
router.post('/', authorize(PERMISSIONS.PRODUCT_CREATE), uploadImage, validate(createProductSchema), productController.create);
router.post('/ai-describe', authorize(PERMISSIONS.PRODUCT_CREATE), validate(aiDescribeProductSchema), productController.aiDescribe);
router.post('/ai-analyze-image', authorize(PERMISSIONS.PRODUCT_CREATE), uploadImage, productController.analyzeImage);
router.get('/:id', authorize(PERMISSIONS.PRODUCT_VIEW), validate(productIdParamsSchema), productController.getById);
router.patch('/:id', authorize(PERMISSIONS.PRODUCT_UPDATE), uploadImage, validate({ ...updateProductSchema, params: productIdParamsSchema.params }), productController.update);
router.delete('/:id', authorize(PERMISSIONS.PRODUCT_DELETE), validate(productIdParamsSchema), productController.remove);

export default router;
