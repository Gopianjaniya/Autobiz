import { asyncHandler } from '../../utils/asyncHandler.js';
import { productService } from './product.service.js';

export const productController = {
    list: asyncHandler(async (req, res) => {
        const { search, category, includeUnavailable } = req.query;
        const products = await productService.list(req.workspaceId, {
            search,
            category,
            includeUnavailable: includeUnavailable === 'true'
        });
        res.status(200).json({ status: 'success', data: { products } });
    }),

    create: asyncHandler(async (req, res) => {
        const { product, storyStatus } = await productService.create(req.workspaceId, req.body, req.file);
        res.status(201).json({ status: 'success', data: { product, storyStatus } });
    }),

    getById: asyncHandler(async (req, res) => {
        const product = await productService.getById(req.workspaceId, req.params.id);
        res.status(200).json({ status: 'success', data: { product } });
    }),

    update: asyncHandler(async (req, res) => {
        const product = await productService.update(req.workspaceId, req.params.id, req.body, req.file);
        res.status(200).json({ status: 'success', data: { product } });
    }),

    remove: asyncHandler(async (req, res) => {
        const result = await productService.remove(req.workspaceId, req.params.id);
        res.status(200).json({ status: 'success', data: result });
    }),

    aiDescribe: asyncHandler(async (req, res) => {
        const result = await productService.aiDescribe(req.workspaceId, req.body);
        res.status(200).json({ status: 'success', data: result });
    }),

    analyzeImage: asyncHandler(async (req, res) => {
        const result = await productService.analyzeImage(req.workspaceId, req.file);
        res.status(200).json({ status: 'success', data: result });
    })
};
