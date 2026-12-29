import mongoose from 'mongoose';
import { Workflow } from '../workflows/workflow.model.js';
import { Enquiry } from '../enquiries/enquiry.model.js';
import { Task } from '../tasks/task.model.js';
import { AppError } from '../../utils/AppError.js';

export const searchService = {
    globalSearch: async(workspaceId, queryStr) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }

        const trimmed = (queryStr || '').trim();
        if (!trimmed) {
            return { workflows: [], enquiries: [], tasks: [] };
        }

        // Sanitize regex input to prevent ReDoS and NoSQL injection
        const safeQuery = trimmed.slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(safeQuery, 'i');
        const wsObjectId = new mongoose.Types.ObjectId(workspaceId);

        const [workflows, enquiries, tasks] = await Promise.all([
            Workflow.find({
                workspaceId: wsObjectId,
                $or: [{ title: regex }, { description: regex }]
            })
            .select('_id title description status')
            .limit(5)
            .lean(),

            Enquiry.find({
                workspaceId: wsObjectId,
                $or: [
                    { name: regex },
                    { email: regex },
                    { subject: regex },
                    { company: regex }
                ]
            })
            .select('_id name email subject company status category')
            .limit(5)
            .lean(),

            Task.find({
                workspaceId: wsObjectId,
                $or: [{ title: regex }, { description: regex }]
            })
            .select('_id title status priority')
            .limit(5)
            .lean()
        ]);

        return {
            workflows: workflows.map(w => ({
                id: w._id,
                title: w.title,
                subtitle: w.description || `Status: ${w.status}`,
                type: 'workflow',
                url: '/workflows'
            })),
            enquiries: enquiries.map(e => ({
                id: e._id,
                title: e.name || e.email,
                subtitle: e.subject || e.company || `Category: ${e.category || 'General'}`,
                type: 'enquiry',
                url: '/enquiries'
            })),
            tasks: tasks.map(t => ({
                id: t._id,
                title: t.title,
                subtitle: `Priority: ${t.priority} • Status: ${t.status}`,
                type: 'task',
                url: '/tasks'
            }))
        };
    }
};