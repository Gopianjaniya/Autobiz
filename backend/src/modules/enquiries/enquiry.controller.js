import { asyncHandler } from '../../utils/asyncHandler.js';
import { enquiryService } from './enquiry.service.js';
import { resolveRoleScope } from '../tasks/task.service.js';

const hasEmployeeEnquiryAccess = (enquiry, req) => {
    const { isOwnerOrAdmin, isEmployee, effectiveDept } = resolveRoleScope({
        userRole: req.workspaceRole,
        globalRole: req.user?.role,
        userDepartment: req.membership?.category
    });
    if (isOwnerOrAdmin || !isEmployee) return true;
    const assignee = enquiry.assignedTo?._id || enquiry.assignedTo;
    if (assignee && String(assignee) === String(req.user._id)) return true;
    return Boolean(effectiveDept && String(enquiry.category || '').trim().toLowerCase() === effectiveDept.toLowerCase());
};

export const enquiryController = {
    list: asyncHandler(async(req, res) => {
        const result = await enquiryService.list(req.workspaceId, req.query, req.user?._id, req.workspaceRole, req.user?.role, req.membership?.category);
        res.status(200).json({
            status: 'success',
            data: result
        });
    }),

    getCounts: asyncHandler(async(req, res) => {
        const counts = await enquiryService.getCounts(req.workspaceId, req.user?._id, req.workspaceRole, req.user?.role, req.membership?.category);
        res.status(200).json({
            status: 'success',
            data: { counts }
        });
    }),

    createPublic: asyncHandler(async(req, res) => {
        const { Workspace } = await import('../workspaces/workspace.model.js');
        const mongoose = (await import('mongoose')).default;
        const orgParam = String(req.params.workspaceId || '').trim();
        let workspaceId = orgParam;
        let workspaceSlug = '';
        if (!mongoose.Types.ObjectId.isValid(orgParam)) {
            const ws = await Workspace.findOne({ slug: orgParam.toLowerCase() });
            if (!ws) return res.status(404).json({ status: 'fail', message: 'Store not found' });
            if (ws.storeSettings?.storeEnabled === false) {
                return res.status(404).json({ status: 'fail', message: 'This storefront is currently unavailable' });
            }
            workspaceId = ws._id.toString();
            workspaceSlug = ws.slug;
        } else {
            const ws = await Workspace.findById(orgParam);
            if (!ws) return res.status(404).json({ status: 'fail', message: 'Store not found' });
            if (ws.storeSettings?.storeEnabled === false) {
                return res.status(404).json({ status: 'fail', message: 'This storefront is currently unavailable' });
            }
            workspaceId = ws._id.toString();
            workspaceSlug = ws.slug;
        }
        const body = req.body || {};
        // Storefront quick-inquiry sends customerName/customerPhone/productId;
        // legacy website forms send name/email/phone. Support both.
        const name = String(body.customerName || body.name || '').trim();
        const phone = String(body.customerPhone || body.phone || '').trim();
        const productId = body.productId;
        let productName = '';
        let productPrice = null;
        if (productId) {
            try {
                const { Product } = await import('../products/product.model.js');
                const product = await Product.findOne({ _id: productId, workspaceId });
                if (product) {
                    productName = product.name;
                    productPrice = product.price;
                }
            } catch { /* ignore invalid id */ }
        }
        const message = String(body.message || '').trim() ||
            (productName ? `Hi, I am interested in ${productName}. Please share best price and availability.` : '');
        const email = body.email || `store-lead@${String(workspaceId).slice(-6)}.autobiz.local`;
        if (!name || !message) {
            return res.status(400).json({ status: 'fail', message: 'Name and message are required' });
        }

        const { isDuplicate, enquiry } = await enquiryService.createCustomerEnquiry(workspaceId, {
            name,
            email,
            phone,
            subject: productName ? `Quick Inquiry: ${productName}` : 'Website Customer Enquiry',
            message,
            source: 'website',
            priority: 'medium',
            metadata: {
                ...(workspaceSlug ? { storeSlug: workspaceSlug } : {}),
                ...(productId ? { productId: String(productId), productName, productPrice, origin: 'storefront_quick_inquiry' } : {})
            }
        }, null, 'Public Customer');

        res.status(isDuplicate ? 200 : 201).json({
            status: 'success',
            message: isDuplicate
                ? 'Your enquiry is already active! Our team will contact you shortly.'
                : 'Enquiry received successfully. Our team will contact you shortly.',
            data: {
                isDuplicate,
                enquiryId: enquiry._id,
                organizationId: enquiry.workspaceId,
                category: enquiry.category,
                department: enquiry.department,
                customerPhone: enquiry.metadata?.phoneNormalized || enquiry.phone || '',
                status: enquiry.status
            }
        });
    }),

    getById: asyncHandler(async(req, res) => {
        const enquiry = await enquiryService.getById(req.params.id, req.workspaceId);
        if (!hasEmployeeEnquiryAccess(enquiry, req)) {
            return res.status(403).json({ status: 'fail', message: 'Enquiry not accessible' });
        }
        res.status(200).json({
            status: 'success',
            data: { enquiry }
        });
    }),

    create: asyncHandler(async(req, res) => {
        const userName = req.user?.name || (req.user?.email ? req.user.email.split('@')[0] : 'User');
        const userId = req.user?._id || null;
        const enquiry = await enquiryService.create(req.workspaceId, req.body, userId, userName);
        res.status(201).json({
            status: 'success',
            data: { enquiry }
        });
    }),

    updateStatus: asyncHandler(async(req, res) => {
        const userName = req.user?.name || (req.user?.email ? req.user.email.split('@')[0] : 'User');
        const userId = req.user?._id || null;
        const { isEmployee } = resolveRoleScope({
            userRole: req.workspaceRole,
            globalRole: req.user?.role,
            userDepartment: req.membership?.category
        });
        if (isEmployee) {
            const owned = await enquiryService.getById(req.params.id, req.workspaceId);
            if (!hasEmployeeEnquiryAccess(owned, req)) {
                return res.status(403).json({ status: 'fail', message: 'You can only update enquiries in your department or assigned to you' });
            }
        }
        const enquiry = await enquiryService.updateStatus(
            req.params.id,
            req.workspaceId,
            req.body.status,
            userId,
            userName
        );
        res.status(200).json({
            status: 'success',
            data: { enquiry }
        });
    }),

    assign: asyncHandler(async(req, res) => {
        const { isEmployee } = resolveRoleScope({
            userRole: req.workspaceRole,
            globalRole: req.user?.role,
            userDepartment: req.membership?.category
        });
        if (isEmployee) {
            return res.status(403).json({ status: 'fail', message: 'Only organization owners or admins can reassign enquiries' });
        }
        const userName = req.user?.name || (req.user?.email ? req.user.email.split('@')[0] : 'User');
        const userId = req.user?._id || null;
        const hasAssignedTo = Object.prototype.hasOwnProperty.call(req.body || {}, 'assignedTo');
        const dept = req.body?.category ?? req.body?.department;
        const enquiry = await enquiryService.assign(
            req.params.id,
            req.workspaceId,
            hasAssignedTo ? req.body.assignedTo : undefined,
            userId,
            userName,
            dept
        );
        res.status(200).json({
            status: 'success',
            data: { enquiry }
        });
    }),

    addNote: asyncHandler(async(req, res) => {
        const userName = req.user?.name || (req.user?.email ? req.user.email.split('@')[0] : 'User');
        const userId = req.user?._id || null;
        const { isEmployee } = resolveRoleScope({
            userRole: req.workspaceRole,
            globalRole: req.user?.role,
            userDepartment: req.membership?.category
        });
        if (isEmployee) {
            const owned = await enquiryService.getById(req.params.id, req.workspaceId);
            if (!hasEmployeeEnquiryAccess(owned, req)) {
                return res.status(403).json({ status: 'fail', message: 'You can only add notes to enquiries in your department or assigned to you' });
            }
        }
        const enquiry = await enquiryService.addNote(
            req.params.id,
            req.workspaceId,
            req.body.text,
            userId,
            userName
        );
        res.status(201).json({
            status: 'success',
            data: { enquiry }
        });
    }),

    generateAiReplyDraft: asyncHandler(async(req, res) => {
        const { isEmployee } = resolveRoleScope({
            userRole: req.workspaceRole,
            globalRole: req.user?.role,
            userDepartment: req.membership?.category
        });
        if (isEmployee) {
            const owned = await enquiryService.getById(req.params.id, req.workspaceId);
            if (!hasEmployeeEnquiryAccess(owned, req)) {
                return res.status(403).json({ status: 'fail', message: 'You can only generate AI drafts for enquiries in your department or assigned to you' });
            }
        }
        const result = await enquiryService.generateAiReplyDraft(req.params.id, req.workspaceId);
        res.status(200).json({
            status: 'success',
            data: result
        });
    })
};