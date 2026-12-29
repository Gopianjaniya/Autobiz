import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { logger } from '../src/config/logger.js';
import { AuditLog } from '../src/modules/audit/auditLog.model.js';
import { Session } from '../src/modules/auth/session.model.js';
import { AutoStoryLog } from '../src/modules/autostory/autoStory.model.js';
import { Enquiry } from '../src/modules/enquiries/enquiry.model.js';
import { Execution } from '../src/modules/executions/execution.model.js';
import { Integration } from '../src/modules/integrations/integration.model.js';
import { Invitation } from '../src/modules/invitations/invitation.model.js';
import { Notification } from '../src/modules/notifications/notification.model.js';
import { Product } from '../src/modules/products/product.model.js';
import { Task } from '../src/modules/tasks/task.model.js';
import { Trigger } from '../src/modules/triggers/trigger.model.js';
import { User } from '../src/modules/users/user.model.js';
import { WebhookEvent } from '../src/modules/webhooks/webhookEvent.model.js';
import { ChatMessage } from '../src/modules/whatsapp/chatMessage.model.js';
import { Workflow } from '../src/modules/workflows/workflow.model.js';
import { JoinRequest } from '../src/modules/workspaces/joinRequest.model.js';
import { Membership } from '../src/modules/workspaces/membership.model.js';
import { Workspace } from '../src/modules/workspaces/workspace.model.js';

const MODELS = [
    ['User', User],
    ['Session', Session],
    ['Workspace', Workspace],
    ['Membership', Membership],
    ['JoinRequest', JoinRequest],
    ['Invitation', Invitation],
    ['Product', Product],
    ['Enquiry', Enquiry],
    ['Task', Task],
    ['ChatMessage', ChatMessage],
    ['AutoStoryLog', AutoStoryLog],
    ['Workflow', Workflow],
    ['Execution', Execution],
    ['Trigger', Trigger],
    ['WebhookEvent', WebhookEvent],
    ['Integration', Integration],
    ['Notification', Notification],
    ['AuditLog', AuditLog]
];

async function createIndexes() {
    try {
        logger.info('Connecting to MongoDB to build indexes...');
        await mongoose.connect(env.MONGODB_URI);

        for (const [name, Model] of MODELS) {
            logger.info(`Creating ${name} indexes...`);
            await Model.createIndexes();
        }

        logger.info('All database indexes created successfully.');
        await mongoose.disconnect();
        process.exit(0);
    } catch (error) {
        logger.error('Index creation failed (or DB not running): ' + error.message);
        process.exit(1);
    }
}

createIndexes();
