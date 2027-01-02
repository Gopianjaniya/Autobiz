import mongoose from 'mongoose';
import { Enquiry } from './enquiry.model.js';
import { Workflow } from '../workflows/workflow.model.js';
import { Task } from '../tasks/task.model.js';
import { Membership } from '../workspaces/membership.model.js';
import { User } from '../users/user.model.js';
import { executionService } from '../executions/execution.service.js';
import {
    classifyEnquiryHeuristic,
    classifyEnquiryWithAI,
    buildFallbackEnquiryInsights,
    scoreLeadHeuristic
} from './enquiryClassification.js';
import { Notification } from '../notifications/notification.model.js';
import { Workspace } from '../workspaces/workspace.model.js';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../config/logger.js';
import { normalizePhoneForStorage, formatIndianWhatsAppNumber, phoneLookupVariants } from '../../utils/phoneUtils.js';
import { resolveRoleScope } from '../tasks/task.service.js';

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ALLOWED_DEPARTMENTS = ['Sales', 'Support', 'Delivery', 'Operations', 'General', 'Others'];

export const resolveEnquiryDepartment = (category = '') => {
    const clean = String(category || '').trim().toLowerCase();
    if (clean === 'sales') return 'Sales';
    if (clean === 'delivery') return 'Delivery';
    if (clean === 'support') return 'Support';
    return 'Operations';
};

const isUserAvailableForRouting = (u) =>
    Boolean(u && u.status !== 'inactive' && u.isActive !== false && u.dutyStatus !== 'away');

const notifyWorkspaceOwnersUnassigned = async ({ workspaceId, enquiry }) => {
    try {
        if (mongoose.connection.readyState !== 1) return;
        const wsObjId = new mongoose.Types.ObjectId(workspaceId);
        const adminMembers = await Membership.find({
            workspaceId: wsObjId,
            role: { $in: ['owner', 'admin'] },
            membershipStatus: 'active'
        })
            .select('userId')
            .lean();

        // Recipients are the ACTIVE owner/admin memberships only. A revoked owner/admin
        // must not keep receiving workspace notifications.
        const recipientIds = new Set(adminMembers.map((m) => String(m.userId)));
        if (recipientIds.size === 0) return;

        await Notification.insertMany(
            Array.from(recipientIds).map((userId) => ({
                workspaceId: wsObjId,
                userId: new mongoose.Types.ObjectId(userId),
                title: `Unassigned ${enquiry.category || 'Customer'} Enquiry: ${enquiry.name}`,
                message: `No active on-duty staff found for ${enquiry.category || 'General'}. Please review and assign ${enquiry.name}'s enquiry.`,
                type: 'warning',
                link: '/enquiries'
            }))
        );
    } catch (err) {
        logger.warn(`Owner unassigned enquiry notification skipped: ${err.message}`);
    }
};

const assignAvailableStaffForCategory = async ({ enquiry, workspaceId, phoneDigits, rawPhone }) => {
    const departmentRole = String(enquiry.category || '').toLowerCase();
    let assignee = null;

    if (['sales', 'support', 'delivery'].includes(departmentRole)) {
        if (phoneDigits) {
            const lastAssigned = await Enquiry.findOne({
                workspaceId: new mongoose.Types.ObjectId(workspaceId),
                _id: { $ne: enquiry._id },
                assignedTo: { $ne: null },
                $or: [
                    { 'metadata.phoneNormalized': phoneDigits },
                    { phone: { $in: phoneLookupVariants(rawPhone) } }
                ]
            })
                .sort({ createdAt: -1 })
                .select('assignedTo')
                .lean();

            if (lastAssigned?.assignedTo) {
                const deptRegex = new RegExp(`^${escapeRegex(departmentRole)}$`, 'i');
                const membership = await Membership.findOne({
                    workspaceId,
                    userId: lastAssigned.assignedTo,
                    membershipStatus: 'active',
                    $or: [{ role: departmentRole }, { role: 'employee', category: deptRegex }]
                });
                const liveUser = membership
                    ? await User.findById(lastAssigned.assignedTo).select('status isActive dutyStatus')
                    : null;
                if (membership && isUserAvailableForRouting(liveUser)) assignee = lastAssigned.assignedTo;
            }
        }

        if (!assignee) {
            const deptRegex = new RegExp(`^${escapeRegex(departmentRole)}$`, 'i');
            const members = await Membership.find({
                workspaceId,
                membershipStatus: 'active',
                $or: [{ role: departmentRole }, { role: 'employee', category: deptRegex }]
            }).sort({ createdAt: 1 });

            const eligibleUserIds = [];
            for (const member of members) {
                const liveUser = await User.findById(member.userId).select('status isActive dutyStatus');
                if (isUserAvailableForRouting(liveUser)) {
                    eligibleUserIds.push(member.userId);
                }
            }

            if (eligibleUserIds.length === 1) {
                assignee = eligibleUserIds[0];
            } else if (eligibleUserIds.length > 1) {
                const loadCounts = await Enquiry.aggregate([
                    {
                        $match: {
                            workspaceId: new mongoose.Types.ObjectId(workspaceId),
                            assignedTo: { $in: eligibleUserIds },
                            status: { $in: ['new', 'in_progress', 'reopened'] }
                        }
                    },
                    { $group: { _id: '$assignedTo', openCount: { $sum: 1 } } }
                ]);
                const loadMap = new Map(loadCounts.map((row) => [String(row._id), row.openCount]));
                let bestUserId = eligibleUserIds[0];
                let bestCount = loadMap.get(String(bestUserId)) ?? 0;
                for (const candidateId of eligibleUserIds.slice(1)) {
                    const count = loadMap.get(String(candidateId)) ?? 0;
                    if (count < bestCount) {
                        bestCount = count;
                        bestUserId = candidateId;
                    }
                }
                assignee = bestUserId;
            }
        }
    }

    if (assignee) {
        enquiry.assignedTo = assignee;
        await enquiry.save();
    } else if (!enquiry.assignedTo) {
        await notifyWorkspaceOwnersUnassigned({ workspaceId, enquiry });
    }
    return assignee;
};

const enrichEnquiryWithAI = async ({
    enquiryId,
    workspaceId,
    subject,
    message,
    productName,
    customerName,
    heuristic,
    explicitCategory,
    explicitAssignedTo,
    phoneDigits,
    rawPhone
}) => {
    const aiResult = await classifyEnquiryWithAI({
        subject,
        message,
        productName,
        workspaceId
    });
    if (!aiResult || mongoose.connection.readyState !== 1) return false;

    const enquiry = await Enquiry.findById(enquiryId);
    if (!enquiry) return false;

    const aiDept = aiResult.department || aiResult.category;
    const shouldApplyAiCategory =
        (!explicitCategory || explicitCategory === 'Others') &&
        Boolean(aiDept && aiDept !== 'Others');

    const prevCategory = enquiry.category;
    if (shouldApplyAiCategory) {
        enquiry.category = aiDept;
        enquiry.department = resolveEnquiryDepartment(aiDept);
        enquiry.confidenceScore = aiResult.confidence ?? 0.9;
    }
    if (aiResult.priority && (shouldApplyAiCategory || !enquiry.priority || enquiry.priority === 'medium')) {
        enquiry.priority = aiResult.priority;
    }
    enquiry.aiSummary = aiResult.summary || enquiry.aiSummary;
    enquiry.aiSentiment = aiResult.sentiment || enquiry.aiSentiment;
    enquiry.aiDraftReply = aiResult.draftReply || enquiry.aiDraftReply;
    // AI lead score (overrides the heuristic baseline from create)
    if (typeof aiResult.leadScore === 'number' && Number.isFinite(aiResult.leadScore)) {
        enquiry.leadScore = Math.max(0, Math.min(100, Math.round(aiResult.leadScore)));
        enquiry.leadScoreReason = String(aiResult.leadScoreReason || '').slice(0, 240);
        enquiry.leadScoredAt = new Date();
    }
    const categoryChanged = shouldApplyAiCategory && prevCategory !== enquiry.category;
    if (categoryChanged && !explicitAssignedTo) {
        enquiry.assignedTo = null;
    }
    await enquiry.save();

    if ((categoryChanged || (shouldApplyAiCategory && !enquiry.assignedTo)) && !explicitAssignedTo) {
        await assignAvailableStaffForCategory({ enquiry, workspaceId, phoneDigits, rawPhone });
    }
    return true;
};

const buildEnquiryAccessAndClauses = ({ userId, userRole, globalRole, userDepartment }) => {
    // Internal / service-level calls (no identity context at all) are trusted to be
    // already tenant-scoped by workspaceId. Only a verified workspace role restricts
    // results: anything other than owner/admin/manager gets employee-style scoping
    // (fail closed — no workspace role must never mean "see everything").
    if (!userRole) return [];
    const { isOwnerOrAdmin, effectiveDept } = resolveRoleScope({
        userRole,
        globalRole,
        userDepartment
    });
    if (isOwnerOrAdmin) return [];

    const scopeOr = [];
    if (userId && mongoose.Types.ObjectId.isValid(String(userId))) {
        scopeOr.push({ assignedTo: new mongoose.Types.ObjectId(String(userId)) });
    }
    if (effectiveDept) {
        scopeOr.push({ category: new RegExp(`^${escapeRegex(effectiveDept)}$`, 'i') });
    }
    return scopeOr.length > 0 ? [{ $or: scopeOr }] : [{ _id: null }];
};

export const enquiryService = {
    list: async(workspaceId, query = {}, userId = null, userRole = null, globalRole = null, userDepartment = null) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }

        const wsObjectId = new mongoose.Types.ObjectId(workspaceId);
        const filter = { workspaceId: wsObjectId };
        const andClauses = buildEnquiryAccessAndClauses({ userId, userRole, globalRole, userDepartment });

        // Direct employee filter (Assigned to Me)
        if (query.assignedTo === 'me' && userId && mongoose.Types.ObjectId.isValid(String(userId))) {
            andClauses.push({ assignedTo: new mongoose.Types.ObjectId(String(userId)) });
        }

        // Status filter
        if (query.status && query.status !== 'all') {
            if (query.status === 'automated') {
                filter.isAutomated = true;
            } else {
                filter.status = query.status.toLowerCase();
            }
        }

        // Category filter
        if (query.category && query.category !== 'all') {
            filter.category = query.category;
        }

        // Source filter
        if (query.source && query.source !== 'all') {
            filter.source = query.source.toLowerCase();
        }

        // Priority filter
        if (query.priority && query.priority !== 'all') {
            filter.priority = query.priority.toLowerCase();
        }

        // Lead score filter: hot/warm/cold buckets or explicit minimum
        if (query.leadScore && query.leadScore !== 'all') {
            const bucket = String(query.leadScore).toLowerCase();
            if (bucket === 'hot') filter.leadScore = { $gte: 70 };
            else if (bucket === 'warm') filter.leadScore = { $gte: 40, $lt: 70 };
            else if (bucket === 'cold') filter.leadScore = { $lt: 40 };
        }
        if (query.minScore) {
            const min = parseInt(query.minScore, 10);
            if (Number.isFinite(min)) {
                filter.leadScore = { ...(filter.leadScore || {}), $gte: min };
            }
        }

        // Search by customer name, email, subject, phone, company (combined with $and so it never overrides role scoping)
        if (query.search && query.search.trim()) {
            const safeSearch = escapeRegex(query.search.trim().slice(0, 60));
            const regex = new RegExp(safeSearch, 'i');
            andClauses.push({
                $or: [
                    { name: regex },
                    { email: regex },
                    { subject: regex },
                    { phone: regex },
                    { company: regex }
                ]
            });
        }

        if (andClauses.length > 0) {
            filter.$and = andClauses;
        }

        // Date range filtering
        if (query.from || query.to) {
            filter.createdAt = {};
            if (query.from) filter.createdAt.$gte = new Date(query.from);
            if (query.to) filter.createdAt.$lte = new Date(query.to);
        }

        // Pagination
        const page = Math.max(1, parseInt(query.page, 10) || 1);
        const limit = Math.min(500, Math.max(1, parseInt(query.limit, 10) || 20));
        const skip = (page - 1) * limit;

        // Sort: default newest-first; "leadScore" sorts hottest leads first (nulls last)
        const sortSpec =
            String(query.sort || '').toLowerCase() === 'leadscore'
                ? { leadScore: -1, createdAt: -1 }
                : { createdAt: -1 };

        const [enquiries, total] = await Promise.all([
            Enquiry.find(filter)
                .sort(sortSpec)
                .skip(skip)
                .limit(limit)
                .populate('assignedTo', '_id name email role avatar')
                .populate('taskId', '_id title status priority department')
                .lean(),
            Enquiry.countDocuments(filter)
        ]);

        return {
            enquiries,
            pagination: {
                total,
                page,
                limit,
                pages: Math.ceil(total / limit) || 1
            }
        };
    },

    getCounts: async(workspaceId, userId = null, userRole = null, globalRole = null, userDepartment = null) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }

        const wsObjectId = new mongoose.Types.ObjectId(workspaceId);
        const baseFilter = { workspaceId: wsObjectId };
        const andClauses = buildEnquiryAccessAndClauses({ userId, userRole, globalRole, userDepartment });
        if (andClauses.length > 0) {
            baseFilter.$and = andClauses;
        }

        const [
            allCount,
            newCount,
            inProgressCount,
            resolvedCount,
            closedCount,
            automatedCount,
            hotCount
        ] = await Promise.all([
            Enquiry.countDocuments(baseFilter),
            Enquiry.countDocuments({ ...baseFilter, status: { $in: ['new', 'reopened'] } }),
            Enquiry.countDocuments({ ...baseFilter, status: 'in_progress' }),
            Enquiry.countDocuments({ ...baseFilter, status: { $in: ['resolved', 'completed', 'delivered'] } }),
            Enquiry.countDocuments({ ...baseFilter, status: 'closed' }),
            Enquiry.countDocuments({ ...baseFilter, isAutomated: true }),
            Enquiry.countDocuments({ ...baseFilter, leadScore: { $gte: 70 } })
        ]);

        return {
            all: allCount,
            new: newCount,
            in_progress: inProgressCount,
            resolved: resolvedCount,
            closed: closedCount,
            automated: automatedCount,
            hot: hotCount
        };
    },

    getById: async(id, workspaceId) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }
        if (!mongoose.Types.ObjectId.isValid(id)) {
            throw new AppError('Enquiry not found', 404);
        }

        const enquiry = await Enquiry.findOne({ _id: id, workspaceId })
            .populate('assignedTo', '_id name email role avatar')
            .populate('notes.createdBy', '_id name email')
            .populate('executionId', '_id status durationMs startedAt completedAt')
            .populate('taskId', '_id title status priority');

        if (!enquiry) {
            throw new AppError('Enquiry not found in this workspace', 404);
        }

        return enquiry;
    },

    create: async(workspaceId, data, currentUserId, currentUserName = 'User') => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }

        const { name, email, phone, company, subject, message, priority, category, source, metadata, assignedTo } = data;

        if (!name || !name.trim()) {
            throw new AppError('Customer name is required', 400);
        }
        if (!email || !email.trim()) {
            throw new AppError('Customer email is required', 400);
        }
        if (!message || !message.trim()) {
            throw new AppError('Message content is required', 400);
        }

        // Perform fast keyword heuristic first; AI enrichment runs non-blockingly below
        const heuristic = classifyEnquiryHeuristic(subject, message);
        const resolvedCategory = category && category !== 'Others' ? category : heuristic.category;
        const initialInsights = buildFallbackEnquiryInsights({
            subject,
            message,
            category: resolvedCategory,
            priority: priority || 'medium',
            customerName: name,
            productName: metadata?.productName || ''
        });

        // Normalize the phone so '8770915122' and '+91 8770915122' are stored identically
        const normalizedPhone = phone ? normalizePhoneForStorage(phone) : '';
        const enrichedMetadata = {
            ...(metadata && typeof metadata === 'object' ? metadata : {}),
            phoneNormalized: normalizedPhone ? formatIndianWhatsAppNumber(normalizedPhone) : ''
        };

        // Instant heuristic lead score (no AI cost) — AI enrichment refines it moments later
        const initialLeadScore = scoreLeadHeuristic({
            subject,
            message,
            source: source || 'manual',
            priority: priority || 'medium',
            sentiment: initialInsights.sentiment,
            hasPhone: Boolean(normalizedPhone)
        });

        const initialNotes = [];
        if (currentUserId && mongoose.Types.ObjectId.isValid(currentUserId)) {
            initialNotes.push({
                text: `Enquiry recorded manually by ${currentUserName}`,
                createdBy: new mongoose.Types.ObjectId(currentUserId),
                authorName: currentUserName,
                createdAt: new Date()
            });
        }

        const enquiryDoc = new Enquiry({
            workspaceId,
            name: name.trim(),
            email: email.trim().toLowerCase(),
            phone: normalizedPhone,
            company: company ? company.trim() : '',
            subject: subject ? subject.trim() : 'Customer Enquiry',
            message: message.trim(),
            source: source || 'manual',
            category: resolvedCategory,
            department: resolveEnquiryDepartment(resolvedCategory),
            classificationStatus: heuristic.classificationStatus,
            confidenceScore: heuristic.confidenceScore,
            priority: priority || 'medium',
            status: 'new',
            aiSummary: initialInsights.summary,
            aiSentiment: initialInsights.sentiment,
            aiDraftReply: initialInsights.draftReply,
            leadScore: initialLeadScore.leadScore,
            leadScoreReason: initialLeadScore.leadScoreReason,
            leadScoredAt: new Date(),
            assignedTo:
                assignedTo && mongoose.Types.ObjectId.isValid(assignedTo)
                    ? new mongoose.Types.ObjectId(assignedTo)
                    : null,
            metadata: enrichedMetadata,
            notes: initialNotes
        });

        // Trigger active workflow automation if configured in this workspace
        try {
            const activeWorkflow = await Workflow.findOne({ workspaceId, status: 'active' });
            if (activeWorkflow) {
                const exec = await executionService.triggerExecution(
                    workspaceId,
                    activeWorkflow._id,
                    enquiryDoc.source === 'manual' ? 'manual' : 'webhook',
                    {
                        enquiryId: enquiryDoc._id.toString(),
                        customerName: enquiryDoc.name,
                        email: enquiryDoc.email,
                        category: enquiryDoc.category,
                        message: enquiryDoc.message,
                        priority: enquiryDoc.priority
                    }
                );
                enquiryDoc.isAutomated = true;
                enquiryDoc.executionId = exec._id;
            }
        } catch (wfErr) {
            logger.warn(`Workflow execution trigger skipped for enquiry: ${wfErr.message}`);
        }

        await enquiryDoc.save();

        // Non-blocking AI enrichment (capped wait so HTTP never stalls; updates DB in background if slow)
        const enrichmentPromise = enrichEnquiryWithAI({
            enquiryId: enquiryDoc._id,
            workspaceId,
            subject: enquiryDoc.subject,
            message: enquiryDoc.message,
            productName: enrichedMetadata.productName || '',
            customerName: enquiryDoc.name,
            heuristic,
            explicitCategory: category,
            explicitAssignedTo: Boolean(assignedTo && mongoose.Types.ObjectId.isValid(assignedTo)),
            phoneDigits: enrichedMetadata.phoneNormalized,
            rawPhone: normalizedPhone
        }).catch((err) => {
            logger.warn(`AI enrichment skipped for enquiry ${enquiryDoc._id}: ${err.message}`);
            return false;
        });

        const enrichedInTime = await Promise.race([
            enrichmentPromise,
            new Promise((resolve) => setTimeout(() => resolve(false), 3500))
        ]);
        if (enrichedInTime) {
            const refreshed = await Enquiry.findById(enquiryDoc._id);
            if (refreshed) return refreshed;
        }
        return enquiryDoc;
    },

    /**
     * Customer-facing enquiry intake (public storefront + website forms).
     * Handles both repeat-customer cases:
     *
     * Case A — same customer (phone) while they already have an ACTIVE enquiry:
     *   no duplicate card; the message is appended to the existing enquiry
     *   (product badge is refreshed to the newest asked product).
     * Case B — same customer + no active enquiry:
     *   new ticket, auto-assigned to the SAME employee who handled their last
     *   enquiry (continuity) when that employee is still active in the matching
     *   department; otherwise standard department routing.
     */
    createCustomerEnquiry: async(workspaceId, data, currentUserId, currentUserName = 'Customer') => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }
 
        const rawPhone = String(data.phone || '').trim();
        const phoneDigits = formatIndianWhatsAppNumber(rawPhone);
        const productId = data?.metadata?.productId ? String(data.metadata.productId) : null;
 
        // ---------- Case A: duplicate prevention (same phone, active enquiry) ----------
        if (phoneDigits) {
            const matchStage = {
                workspaceId: new mongoose.Types.ObjectId(workspaceId),
                status: { $in: ['new', 'in_progress', 'reopened'] },
                $and: [
                    {
                        $or: [
                            { 'metadata.phoneNormalized': phoneDigits },
                            { phone: { $in: phoneLookupVariants(rawPhone) } }
                        ]
                    }
                ]
            };
 
            const existing = await Enquiry.findOne(matchStage).sort({ createdAt: -1 });
            if (existing) {
                const productLabel = data?.metadata?.productName || '';
                existing.notes.push({
                    text: `Customer follow-up${productLabel ? ` for ${productLabel}` : ' via catalog'} (${new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}): ${String(data.message || '').trim().slice(0, 1500)}`,
                    createdBy: null,
                    authorName: data.name ? `${data.name} (Customer)` : 'Customer',
                    createdAt: new Date()
                });
                // Keep the freshest customer name on the card
                if (data.name && String(data.name).trim()) {
                    existing.name = String(data.name).trim();
                }
                // Refresh the product context to the newest product the customer asked about
                if (productId) {
                    existing.metadata = {
                        ...(existing.metadata || {}),
                        productId,
                        productName: data?.metadata?.productName || existing.metadata?.productName || '',
                        productPrice: data?.metadata?.productPrice ?? existing.metadata?.productPrice ?? null
                    };
                    if (data?.metadata?.productName) {
                        existing.subject = `Quick Inquiry: ${data.metadata.productName}`;
                    }
                }
                await existing.save();
                logger.info(`Duplicate storefront enquiry merged into ${existing._id} (phone ${phoneDigits})`);
                return { isDuplicate: true, enquiry: existing };
            }
        }

        // ---------- Case B: new ticket (+ same-employee continuity) ----------
        const enquiry = await enquiryService.create(workspaceId, data, currentUserId, currentUserName);

        try {
            if (!enquiry.assignedTo) {
                await assignAvailableStaffForCategory({ enquiry, workspaceId, phoneDigits, rawPhone });
            }
        } catch (routeErr) {
            logger.warn(`Department auto-routing skipped for enquiry ${enquiry._id}: ${routeErr.message}`);
        }

        return { isDuplicate: false, enquiry };
    },

    updateStatus: async(id, workspaceId, newStatus, currentUserId, currentUserName = 'User') => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }
        if (!mongoose.Types.ObjectId.isValid(id)) {
            throw new AppError('Enquiry not found', 404);
        }

        const allowedStatuses = ['new', 'pending', 'in_progress', 'resolved', 'completed', 'delivered', 'closed', 'reopened'];
        const rawStatus = (newStatus || '').toLowerCase();
        if (!allowedStatuses.includes(rawStatus)) {
            throw new AppError(`Invalid status. Allowed values: ${allowedStatuses.join(', ')}`, 400);
        }
        const normalizedStatus = rawStatus === 'pending' ? 'new' : rawStatus;

        const enquiry = await Enquiry.findOne({ _id: id, workspaceId });
        if (!enquiry) {
            throw new AppError('Enquiry not found', 404);
        }

        enquiry.status = normalizedStatus;
        if (['resolved', 'completed', 'delivered'].includes(normalizedStatus)) {
            enquiry.resolvedAt = new Date();
            enquiry.closedAt = null;
        } else if (normalizedStatus === 'closed') {
            enquiry.closedAt = new Date();
        } else {
            enquiry.resolvedAt = null;
            enquiry.closedAt = null;
        }

        if (currentUserId && mongoose.Types.ObjectId.isValid(currentUserId)) {
            enquiry.notes.push({
                text: `Status changed to ${normalizedStatus} by ${currentUserName}`,
                createdBy: new mongoose.Types.ObjectId(currentUserId),
                authorName: currentUserName,
                createdAt: new Date()
            });
        }

        // Track lifecycle directly on the Enquiry record without creating duplicate Owner Tasks.
        // Only sync if a legacy taskId is already attached.
        if (enquiry.taskId) {
            const mappedTaskStatus =
                normalizedStatus === 'in_progress'
                    ? 'in_progress'
                    : ['resolved', 'completed', 'delivered', 'closed'].includes(normalizedStatus)
                        ? 'done'
                        : 'pending';
            await Task.findOneAndUpdate({ _id: enquiry.taskId, workspaceId }, {
                $set: { status: mappedTaskStatus, completedAt: mappedTaskStatus === 'done' ? new Date() : null }
            }).catch(() => {});
        }

        await enquiry.save();
        return enquiry;
    },

    assign: async(id, workspaceId, assignedToUserId, currentUserId, currentUserName = 'User', departmentOrCategory = undefined) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }
        if (!mongoose.Types.ObjectId.isValid(id)) {
            throw new AppError('Enquiry not found', 404);
        }

        const enquiry = await Enquiry.findOne({ _id: id, workspaceId });
        if (!enquiry) {
            throw new AppError('Enquiry not found', 404);
        }

        // Optional Department / Category reassignment
        if (departmentOrCategory !== undefined) {
            const matchedDept = ALLOWED_DEPARTMENTS.find(
                (d) => d.toLowerCase() === String(departmentOrCategory || '').trim().toLowerCase()
            );
            if (!matchedDept) {
                throw new AppError(`Invalid department. Allowed: ${ALLOWED_DEPARTMENTS.join(', ')}`, 400);
            }
            enquiry.category = matchedDept;
            enquiry.department = resolveEnquiryDepartment(matchedDept);
            if (enquiry.taskId) {
                await Task.findOneAndUpdate({ _id: enquiry.taskId, workspaceId }, { $set: { department: matchedDept } }).catch(() => {});
            }
            if (currentUserId && mongoose.Types.ObjectId.isValid(currentUserId)) {
                enquiry.notes.push({
                    text: `Department changed to ${matchedDept} by ${currentUserName}`,
                    createdBy: new mongoose.Types.ObjectId(currentUserId),
                    authorName: currentUserName,
                    createdAt: new Date()
                });
            }
        }

        // Staff assignment / unassignment (only when assignedToUserId was explicitly supplied)
        if (assignedToUserId !== undefined) {
            if (!assignedToUserId) {
                enquiry.assignedTo = null;
                if (enquiry.taskId) {
                    await Task.findOneAndUpdate({ _id: enquiry.taskId, workspaceId }, { $set: { assignedTo: null } }).catch(() => {});
                }
                if (currentUserId && mongoose.Types.ObjectId.isValid(currentUserId)) {
                    enquiry.notes.push({
                        text: `Enquiry unassigned by ${currentUserName}`,
                        createdBy: new mongoose.Types.ObjectId(currentUserId),
                        authorName: currentUserName,
                        createdAt: new Date()
                    });
                }
            } else {
                if (!mongoose.Types.ObjectId.isValid(assignedToUserId)) {
                    throw new AppError('Invalid assigned user ID', 400);
                }

                // Verify that the assigned user is a legitimate member of this workspace
                const [isMember, assignedUser] = await Promise.all([
                    Membership.exists({
                        workspaceId: new mongoose.Types.ObjectId(workspaceId),
                        userId: new mongoose.Types.ObjectId(assignedToUserId)
                    }),
                    User.findById(assignedToUserId).select('_id name email')
                ]);

                if (!isMember || !assignedUser) {
                    throw new AppError('Assigned user is not an active member of this workspace', 400);
                }

                enquiry.assignedTo = assignedUser._id;

                // For non-Delivery enquiries, link a follow-up task on manual assignment;
                // Delivery orders track their lifecycle directly on the enquiry without a duplicate task.
                if (enquiry.taskId) {
                    await Task.findOneAndUpdate({ _id: enquiry.taskId, workspaceId }, {
                        $set: { assignedTo: assignedUser._id, department: enquiry.category || 'General' }
                    }).catch(() => {});
                } else if (String(enquiry.category || '').toLowerCase() !== 'delivery') {
                    try {
                        const linkedTask = await Task.create({
                            workspaceId,
                            title: `Follow up: ${enquiry.name} (${enquiry.category})`,
                            description: `Customer Message: ${enquiry.message}\nEmail: ${enquiry.email}\nPhone: ${enquiry.phone || 'N/A'}`,
                            department: enquiry.category || 'General',
                            status: 'todo',
                            priority: enquiry.priority,
                            assignedTo: assignedUser._id,
                            dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000)
                        });
                        enquiry.taskId = linkedTask._id;
                    } catch (taskErr) {
                        logger.warn(`Task creation on enquiry assign skipped: ${taskErr.message}`);
                    }
                }

                if (currentUserId && mongoose.Types.ObjectId.isValid(currentUserId)) {
                    enquiry.notes.push({
                        text: `Assigned to ${assignedUser.name || assignedUser.email} by ${currentUserName}`,
                        createdBy: new mongoose.Types.ObjectId(currentUserId),
                        authorName: currentUserName,
                        createdAt: new Date()
                    });
                }
            }
        }

        await enquiry.save();
        return await enquiry.populate('assignedTo', '_id name email role avatar');
    },

    addNote: async(id, workspaceId, text, currentUserId, currentUserName = 'User') => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }
        if (!mongoose.Types.ObjectId.isValid(id)) {
            throw new AppError('Enquiry not found', 404);
        }
        if (!text || !text.trim()) {
            throw new AppError('Note text cannot be empty', 400);
        }

        const enquiry = await Enquiry.findOne({ _id: id, workspaceId });
        if (!enquiry) {
            throw new AppError('Enquiry not found', 404);
        }

        enquiry.notes.push({
            text: text.trim(),
            createdBy: currentUserId && mongoose.Types.ObjectId.isValid(currentUserId) ? new mongoose.Types.ObjectId(currentUserId) : null,
            authorName: currentUserName,
            createdAt: new Date()
        });

        await enquiry.save();
        return enquiry;
    },

    generateAiReplyDraft: async(id, workspaceId) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }
        if (!mongoose.Types.ObjectId.isValid(id)) {
            throw new AppError('Enquiry not found', 404);
        }
        const enquiry = await Enquiry.findOne({ _id: id, workspaceId });
        if (!enquiry) {
            throw new AppError('Enquiry not found', 404);
        }

        const aiResult = await classifyEnquiryWithAI({
            subject: enquiry.subject,
            message: enquiry.message,
            productName: enquiry.metadata?.productName || '',
            workspaceId
        });

        const fallback = buildFallbackEnquiryInsights({
            subject: enquiry.subject,
            message: enquiry.message,
            category: enquiry.category,
            priority: enquiry.priority,
            customerName: enquiry.name,
            productName: enquiry.metadata?.productName || ''
        });

        const chosen = aiResult || fallback;
        enquiry.aiSummary = chosen.summary || enquiry.aiSummary;
        enquiry.aiSentiment = chosen.sentiment || enquiry.aiSentiment;
        enquiry.aiDraftReply = chosen.draftReply || enquiry.aiDraftReply;
        await enquiry.save();

        return {
            enquiry,
            summary: enquiry.aiSummary,
            sentiment: enquiry.aiSentiment,
            draftReply: enquiry.aiDraftReply,
            source: chosen.source || 'mock',
            ...(chosen.limited ? { limited: true } : {})
        };
    }
};
