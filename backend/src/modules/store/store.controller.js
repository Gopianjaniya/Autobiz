import { asyncHandler } from '../../utils/asyncHandler.js';
import { storeService } from './store.service.js';

export const storeController = {
    // GET /store/:orgSlug (public)
    getStorefront: asyncHandler(async (req, res) => {
        const data = await storeService.getStorefront(req.params.orgSlug);
        res.status(200).json({ status: 'success', data });
    }),

    // POST /store/:orgSlug/enquiries (public — "Enquire Now" form)
    createPublicEnquiry: asyncHandler(async (req, res) => {
        const { isDuplicate, enquiry, product, workspace } = await storeService.createPublicEnquiry(
            req.params.orgSlug,
            req.body
        );
        res.status(isDuplicate ? 200 : 201).json({
            status: 'success',
            message: isDuplicate
                ? 'Your enquiry for this product is already active! Our team will contact you shortly.'
                : 'Enquiry submitted successfully. Our team will contact you shortly.',
            data: {
                isDuplicate,
                enquiryId: enquiry._id,
                category: enquiry.category,
                department: enquiry.department,
                customerPhone: enquiry.metadata?.phoneNormalized || enquiry.phone || '',
                organizationName: workspace.name,
                product: product
                    ? { id: product._id, name: product.name, price: product.price }
                    : null,
                whatsappNumber: workspace.storeSettings?.whatsappNumber || ''
            }
        });
    }),

    // POST /store/:orgSlug/whatsapp-lead (public — WhatsApp button lead event)
    logWhatsappLead: asyncHandler(async (req, res) => {
        const result = await storeService.logWhatsappLead(req.params.orgSlug, req.body);
        res.status(202).json({ status: 'success', data: result });
    }),

    // GET /store/:orgSlug/products/:productId/story-image (public — 9:16 story render)
    getStoryImage: asyncHandler(async (req, res) => {
        await storeService.sendStoryImage(req.params.orgSlug, req.params.productId, res);
    })
};
