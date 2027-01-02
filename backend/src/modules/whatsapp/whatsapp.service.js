import mongoose from 'mongoose';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { AppError } from '../../utils/AppError.js';
import { Enquiry } from '../enquiries/enquiry.model.js';
import { Task } from '../tasks/task.model.js';
import { resolveEnquiryDepartment } from '../enquiries/enquiry.service.js';
import { resolveRoleScope } from '../tasks/task.service.js';
import { Workspace } from '../workspaces/workspace.model.js';
import { Membership } from '../workspaces/membership.model.js';
import { Notification } from '../notifications/notification.model.js';
import { getSocketIO } from '../../sockets/socketServer.js';
import { formatIndianWhatsAppNumber, phoneLookupVariants } from '../../utils/phoneUtils.js';
import { ChatMessage } from './chatMessage.model.js';
import { whatsappProvider } from './whatsapp.provider.js';

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const hasEnquiryChatAccess = (enquiry, { userId, userRole, globalRole, userDepartment }) => {
    const { isOwnerOrAdmin, isEmployee, effectiveDept } = resolveRoleScope({
        userRole,
        globalRole,
        userDepartment
    });
    // Fail closed: only a verified owner/admin/manager workspace role bypasses the
    // assignee + department check (no role must never mean "see everything").
    if (isOwnerOrAdmin) return true;

    const enquiryDept = resolveEnquiryDepartment(enquiry.department || enquiry.category);
    const assignee = enquiry.assignedTo?._id || enquiry.assignedTo;
    const isAssignedToUser = Boolean(assignee && userId && String(assignee) === String(userId));
    if (!isAssignedToUser) return false;

    if (effectiveDept) {
        return effectiveDept.toLowerCase() === enquiryDept.toLowerCase();
    }
    return true;
};

/**
 * Resolves the single workspace that owns the given WhatsApp Cloud API
 * phone number id. This is the tenant-isolation anchor for incoming webhooks:
 * a message may only be attributed to (and mutate) the workspace that owns the
 * receiving business number.
 *
 * Returns a workspaceId string, or null when no unambiguous workspace is mapped.
 */
export const resolveWorkspaceForWhatsAppNumber = async(phoneNumberId) => {
    const clean = String(phoneNumberId || '').trim();
    if (!clean) return null;
    try {
        const ws = await Workspace.findOne({
            'storeSettings.whatsappPhoneNumberId': clean
        })
            .select('_id')
            .lean();
        if (ws?._id) return ws._id;

        // Fallback for single-number deployments: if exactly ONE workspace exists
        // (legacy installs that haven't been mapped yet), attribute to it conservatively.
        // With more than one workspace we refuse to guess (fail closed).
        const workspaces = await Workspace.find().select('_id').limit(2).lean();
        if (workspaces.length === 1) return workspaces[0]._id;
        return null;
    } catch (err) {
        logger.warn(`resolveWorkspaceForWhatsAppNumber failed: ${err.message}`);
        return null;
    }
};

async function getOwnerAndAdminIds(workspaceId) {
    const wsObjId = new mongoose.Types.ObjectId(workspaceId);
    // Recipients are ACTIVE owner/admin memberships only. Workspace.ownerId is NOT
    // added unconditionally: a revoked/suspended owner must not keep receiving alerts.
    const adminMembers = await Membership.find({
        workspaceId: wsObjId,
        role: { $in: ['owner', 'admin'] },
        membershipStatus: 'active'
    })
        .select('userId')
        .lean();

    return adminMembers.map((m) => String(m.userId));
}

function emitSocketToUsers(userIds, eventName, payload) {
    const io = getSocketIO();
    if (!io) return;
    for (const uid of new Set(userIds.filter(Boolean).map(String))) {
        io.to(`user_${uid}`).emit(eventName, payload);
    }
}

async function resolveScopedEnquiry(enquiryId, workspaceId, actor) {
    if (!workspaceId) throw new AppError('Workspace context is required', 400);
    if (!mongoose.Types.ObjectId.isValid(enquiryId)) {
        throw new AppError('Enquiry not found', 404);
    }
    const enquiry = await Enquiry.findOne({ _id: enquiryId, workspaceId })
        .populate('assignedTo', '_id name email role avatar');
    if (!enquiry) throw new AppError('Enquiry not found in this workspace', 404);
    if (!hasEnquiryChatAccess(enquiry, actor)) {
        throw new AppError('Forbidden: you do not have access to this department chat', 403);
    }
    return enquiry;
}

export const whatsappService = {
    getEnquiryMessages: async (enquiryId, workspaceId, actor) => {
        const enquiry = await resolveScopedEnquiry(enquiryId, workspaceId, actor);
        const messages = await ChatMessage.find({ workspaceId, enquiryId: enquiry._id })
            .sort({ createdAt: 1 })
            .lean();

        const { isOwnerOrAdmin } = resolveRoleScope({
            userRole: actor.userRole,
            globalRole: actor.globalRole,
            userDepartment: actor.userDepartment
        });
        const readPatch = isOwnerOrAdmin ? { isReadByOwner: true } : { isReadByStaff: true };
        await ChatMessage.updateMany(
            { workspaceId, enquiryId: enquiry._id, senderType: 'customer' },
            { $set: readPatch }
        ).catch(() => {});

        const customerPhone = formatIndianWhatsAppNumber(enquiry.phone || '');
        return { enquiry, customerPhone, messages };
    },

    sendEnquiryMessage: async (enquiryId, workspaceId, actor, rawText) => {
        const cleanText = String(rawText || '').trim();
        if (!cleanText) {
            throw new AppError('Message text cannot be empty', 400);
        }

        const enquiry = await resolveScopedEnquiry(enquiryId, workspaceId, actor);
        const customerDigits = formatIndianWhatsAppNumber(enquiry.phone || '');
        if (!customerDigits) {
            throw new AppError('Customer phone / WhatsApp number is missing on this enquiry', 400);
        }

        const department = resolveEnquiryDepartment(enquiry.department || enquiry.category);
        const sendResult = await whatsappProvider.sendTextMessage({
            to: customerDigits,
            text: cleanText
        });

        const chatMessage = await ChatMessage.create({
            workspaceId,
            enquiryId: enquiry._id,
            department,
            assignedStaffId: enquiry.assignedTo?._id || enquiry.assignedTo || null,
            customerPhone: customerDigits,
            senderType: 'staff',
            senderStaffId: actor.userId || null,
            senderStaffName: actor.userName || 'Team Member',
            text: cleanText,
            waMessageId: sendResult.waMessageId || '',
            status: sendResult.status || 'sent',
            isReadByStaff: true,
            isReadByOwner: true
        });

        // Auto-transition pending/new enquiry to in_progress on first staff reply
        const rawStatus = String(enquiry.status || 'new').toLowerCase();
        if (rawStatus === 'new' || rawStatus === 'pending' || rawStatus === 'reopened') {
            enquiry.status = 'in_progress';
            if (enquiry.taskId) {
                await Task.findOneAndUpdate({ _id: enquiry.taskId, workspaceId }, {
                    $set: { status: 'in_progress' }
                }).catch(() => {});
            }
            await enquiry.save();
        }

        const ownerIds = await getOwnerAndAdminIds(workspaceId);
        const assigneeId = enquiry.assignedTo?._id || enquiry.assignedTo;
        emitSocketToUsers(
            [...ownerIds, assigneeId ? String(assigneeId) : null],
            'whatsapp:message',
            {
                workspaceId: String(workspaceId),
                enquiryId: String(enquiry._id),
                department,
                message: chatMessage.toObject()
            }
        );

        return {
            message: chatMessage,
            enquiry,
            simulated: Boolean(sendResult.simulated)
        };
    },

    markThreadRead: async (enquiryId, workspaceId, actor) => {
        const enquiry = await resolveScopedEnquiry(enquiryId, workspaceId, actor);
        const { isOwnerOrAdmin } = resolveRoleScope({
            userRole: actor.userRole,
            globalRole: actor.globalRole,
            userDepartment: actor.userDepartment
        });
        const readPatch = isOwnerOrAdmin ? { isReadByOwner: true } : { isReadByStaff: true };
        await ChatMessage.updateMany(
            { workspaceId, enquiryId: enquiry._id, senderType: 'customer' },
            { $set: readPatch }
        );
        return { marked: true };
    },

    listInboxThreads: async (workspaceId, query = {}, actor) => {
        if (!workspaceId) throw new AppError('Workspace context is required', 400);
        const wsObjId = new mongoose.Types.ObjectId(workspaceId);
        const { isOwnerOrAdmin, isEmployee, effectiveDept } = resolveRoleScope({
            userRole: actor.userRole,
            globalRole: actor.globalRole,
            userDepartment: actor.userDepartment
        });

        const filter = { workspaceId: wsObjId };
        const andClauses = [];

        if (isEmployee && !isOwnerOrAdmin) {
            if (!actor.userId || !mongoose.Types.ObjectId.isValid(String(actor.userId))) {
                return { threads: [], unreadTotal: 0, departmentCounts: {} };
            }
            andClauses.push({ assignedTo: new mongoose.Types.ObjectId(String(actor.userId)) });
            if (effectiveDept) {
                const deptRegex = new RegExp(`^${escapeRegex(effectiveDept)}$`, 'i');
                andClauses.push({ $or: [{ department: deptRegex }, { category: deptRegex }] });
            }
        } else if (query.department && query.department !== 'All') {
            const deptRegex = new RegExp(`^${escapeRegex(String(query.department))}$`, 'i');
            andClauses.push({ $or: [{ department: deptRegex }, { category: deptRegex }] });
        }

        if (query.search && String(query.search).trim()) {
            const safe = escapeRegex(String(query.search).trim().slice(0, 60));
            const regex = new RegExp(safe, 'i');
            andClauses.push({
                $or: [
                    { name: regex },
                    { phone: regex },
                    { message: regex },
                    { 'metadata.productName': regex }
                ]
            });
        }

        if (andClauses.length > 0) filter.$and = andClauses;

        const enquiries = await Enquiry.find(filter)
            .populate('assignedTo', '_id name email role avatar')
            .sort({ updatedAt: -1, createdAt: -1 })
            .limit(100)
            .lean();

        const enquiryIds = enquiries.map((e) => e._id);
        const readField = isOwnerOrAdmin ? 'isReadByOwner' : 'isReadByStaff';

        const msgStats = enquiryIds.length > 0
            ? await ChatMessage.aggregate([
                  { $match: { workspaceId: wsObjId, enquiryId: { $in: enquiryIds } } },
                  { $sort: { createdAt: -1 } },
                  {
                      $group: {
                          _id: '$enquiryId',
                          lastText: { $first: '$text' },
                          lastSenderType: { $first: '$senderType' },
                          lastSenderStaffName: { $first: '$senderStaffName' },
                          lastMessageAt: { $first: '$createdAt' },
                          totalMessages: { $sum: 1 },
                          unreadCount: {
                              $sum: {
                                  $cond: [
                                      {
                                          $and: [
                                              { $eq: ['$senderType', 'customer'] },
                                              { $eq: [`$${readField}`, false] }
                                          ]
                                      },
                                      1,
                                      0
                                  ]
                              }
                          }
                      }
                  }
              ])
            : [];

        const statsMap = new Map(msgStats.map((s) => [String(s._id), s]));

        const threads = enquiries
            .map((e) => {
                const st = statsMap.get(String(e._id));
                const dept = resolveEnquiryDepartment(e.department || e.category);
                const customerPhone = formatIndianWhatsAppNumber(e.phone || '');
                return {
                    enquiryId: e._id,
                    enquiry: { ...e, department: dept, customerPhone },
                    customerPhone,
                    department: dept,
                    assignedTo: e.assignedTo || null,
                    lastText: st?.lastText || e.message || '',
                    lastSenderType: st?.lastSenderType || 'customer',
                    lastSenderStaffName: st?.lastSenderStaffName || '',
                    lastActivityAt: st?.lastMessageAt || e.updatedAt || e.createdAt,
                    totalMessages: st?.totalMessages || 0,
                    unreadCount: st?.unreadCount || 0
                };
            })
            .sort((a, b) => new Date(b.lastActivityAt) - new Date(a.lastActivityAt));

        const unreadTotal = threads.reduce((sum, t) => sum + (t.unreadCount || 0), 0);

        const departmentCounts = { All: threads.length, Sales: 0, Delivery: 0, Support: 0 };
        for (const t of threads) {
            if (t.department === 'Sales') departmentCounts.Sales += 1;
            else if (t.department === 'Delivery') departmentCounts.Delivery += 1;
            else if (t.department === 'Support') departmentCounts.Support += 1;
        }

        return { threads, unreadTotal, departmentCounts };
    },

    verifyWhatsAppChallenge: (query = {}) => {
        const mode = query['hub.mode'];
        const verifyToken = query['hub.verify_token'];
        const challenge = query['hub.challenge'];
        const expected = (
            process.env.WHATSAPP_VERIFY_TOKEN ||
            env.WHATSAPP_VERIFY_TOKEN ||
            ''
        ).trim();

        if (mode === 'subscribe' && expected && verifyToken === expected) {
            return { verified: true, challenge: String(challenge || '') };
        }
        return { verified: false, challenge: '' };
    },

    handleIncomingWebhook: async (payload = {}) => {
        if (payload?.object !== 'whatsapp_business_account' || !Array.isArray(payload.entry)) {
            return { received: true, processedMessages: 0, updatedStatuses: 0 };
        }

        // Workspace isolation: the Meta Cloud API webhook includes the receiving
        // business phone number id in `value.metadata.phone_number_id`. We resolve
        // that to a single workspace and only ever match/mutate records in it.
        const configuredPhoneNumberId = (
            process.env.WHATSAPP_PHONE_NUMBER_ID ||
            env.WHATSAPP_PHONE_NUMBER_ID ||
            ''
        ).trim();

        let processedMessages = 0;
        let updatedStatuses = 0;
        const deliveries = [];

        for (const entry of payload.entry) {
            const changes = Array.isArray(entry?.changes) ? entry.changes : [];
            for (const change of changes) {
                if (change?.field !== 'messages') continue;
                const value = change.value || {};

                // Incoming phone number id for this change (if present)
                const incomingPhoneNumberId = String(value?.metadata?.phone_number_id || '').trim();

                // If a phone number id is present and it doesn't match this server's
                // configured business number, ignore the change entirely (it belongs to
                // another number / workspace we don't serve).
                let workspaceId = null;
                if (incomingPhoneNumberId) {
                    if (!configuredPhoneNumberId || incomingPhoneNumberId !== configuredPhoneNumberId) {
                        logger.warn(`WhatsApp webhook ignored: phone_number_id ${incomingPhoneNumberId} is not mapped to this server`);
                        continue;
                    }
                }
                // Single-number model: all incoming messages for the configured number
                // are attributed to the workspace that owns that number. If no mapping
                // exists we cannot safely attribute the tenant, so fail closed.
                workspaceId = configuredPhoneNumberId
                    ? await resolveWorkspaceForWhatsAppNumber(configuredPhoneNumberId)
                    : null;
                if (!workspaceId) {
                    logger.warn('WhatsApp webhook ignored: no workspace mapped to WhatsApp phone number');
                    continue;
                }

                // 1. Update delivery/read statuses on outgoing messages (TENANT-SCOPED)
                if (Array.isArray(value.statuses)) {
                    for (const st of value.statuses) {
                        const waId = st?.id;
                        const statusVal = String(st?.status || '').toLowerCase();
                        if (!waId || !['sent', 'delivered', 'read', 'failed'].includes(statusVal)) continue;
                        const upd = await ChatMessage.updateOne(
                            { waMessageId: waId, workspaceId },
                            { $set: { status: statusVal } }
                        );
                        if (upd.modifiedCount > 0) updatedStatuses += 1;
                    }
                }

                // 2. Process incoming customer messages
                const incomingList = Array.isArray(value.messages) ? value.messages : [];
                const contacts = Array.isArray(value.contacts) ? value.contacts : [];

                for (const msg of incomingList) {
                    const waMessageId = String(msg?.id || '');
                    const fromRaw = String(msg?.from || '').trim();
                    const text =
                        msg?.text?.body ||
                        msg?.button?.text ||
                        msg?.interactive?.button_reply?.title ||
                        msg?.interactive?.list_reply?.title ||
                        msg?.image?.caption ||
                        msg?.document?.caption ||
                        (msg?.type ? `[${msg.type} message]` : '');

                    if (!fromRaw || !text) continue;

                    if (waMessageId) {
                        const duplicate = await ChatMessage.exists({ waMessageId, workspaceId });
                        if (duplicate) continue;
                    }

                    const normalizedFrom = formatIndianWhatsAppNumber(fromRaw);
                    const lookupVariants = phoneLookupVariants(fromRaw);

                    // Match the customer's most recent active enquiry ONLY within this workspace
                    const phoneFilter = {
                        workspaceId,
                        $or: [
                            ...(normalizedFrom ? [{ 'metadata.phoneNormalized': normalizedFrom }] : []),
                            { phone: { $in: lookupVariants } }
                        ]
                    };

                    let enquiry = await Enquiry.findOne({
                        ...phoneFilter,
                        status: { $in: ['new', 'in_progress', 'reopened'] }
                    }).sort({ updatedAt: -1, createdAt: -1 });

                    if (!enquiry) {
                        enquiry = await Enquiry.findOne(phoneFilter).sort({ createdAt: -1 });
                    }

                    if (!enquiry) {
                        logger.warn(`WhatsApp webhook message ignored: no enquiry matched phone ${normalizedFrom || fromRaw} in workspace ${workspaceId}`);
                        continue;
                    }

                    const department = resolveEnquiryDepartment(enquiry.department || enquiry.category);
                    const assignedStaffId = enquiry.assignedTo ? String(enquiry.assignedTo) : null;

                    const savedMsg = await ChatMessage.create({
                        workspaceId: enquiry.workspaceId,
                        enquiryId: enquiry._id,
                        department,
                        assignedStaffId: enquiry.assignedTo || null,
                        customerPhone: normalizedFrom || fromRaw,
                        senderType: 'customer',
                        senderStaffId: null,
                        senderStaffName:
                            contacts[0]?.profile?.name || enquiry.name || 'Customer',
                        text: String(text).trim().slice(0, 4096),
                        waMessageId,
                        status: 'delivered',
                        isReadByStaff: false,
                        isReadByOwner: false
                    });

                    // Update enquiry timestamp so it floats to top of inbox
                    await Enquiry.updateOne({ _id: enquiry._id }, { $set: { updatedAt: new Date() } }).catch(() => {});

                    // STRICT NOTIFICATION & SOCKET SCOPING:
                    // Notify ONLY the assigned staff member (in their department) + Workspace Owners/Admins.
                    const ownerAdminIds = await getOwnerAndAdminIds(enquiry.workspaceId);
                    const notifRecipients = new Map();
                    for (const oid of ownerAdminIds) {
                        notifRecipients.set(String(oid), '/whatsapp-inbox');
                    }
                    // The assigned staff member is notified only while their membership in
                    // this workspace is still ACTIVE (revoked staff must not get alerts).
                    if (assignedStaffId && mongoose.Types.ObjectId.isValid(assignedStaffId) && !notifRecipients.has(assignedStaffId)) {
                        const assigneeMembership = await Membership.findOne({
                            workspaceId: enquiry.workspaceId,
                            userId: assignedStaffId,
                            membershipStatus: 'active'
                        }).select('_id').lean();
                        if (assigneeMembership) {
                            notifRecipients.set(assignedStaffId, '/employee/whatsapp');
                        }
                    }

                    if (notifRecipients.size > 0) {
                        await Notification.insertMany(
                            Array.from(notifRecipients.entries()).map(([userId, link]) => ({
                                workspaceId: enquiry.workspaceId,
                                userId: new mongoose.Types.ObjectId(userId),
                                title: `WhatsApp (${department}): ${enquiry.name}`,
                                message: String(text).trim().slice(0, 180),
                                type: 'info',
                                link
                            }))
                        ).catch((err) => {
                            logger.warn(`WhatsApp notification skipped: ${err.message}`);
                        });
                    }

                    emitSocketToUsers(
                        Array.from(notifRecipients.keys()),
                        'whatsapp:incoming',
                        {
                            workspaceId: String(enquiry.workspaceId),
                            enquiryId: String(enquiry._id),
                            department,
                            assignedStaffId,
                            customerName: enquiry.name,
                            message: savedMsg.toObject()
                        }
                    );

                    processedMessages += 1;
                    deliveries.push({
                        enquiryId: String(enquiry._id),
                        department,
                        assignedStaffId,
                        notifiedUserIds: Array.from(notifRecipients.keys())
                    });
                }
            }
        }

        return {
            received: true,
            processedMessages,
            updatedStatuses,
            deliveries
        };
    }
};
