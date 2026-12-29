import test from 'node:test';
import assert from 'node:assert';
import mongoose from 'mongoose';
import { env } from '../../src/config/env.js';
import { dashboardService } from '../../src/modules/dashboard/dashboard.service.js';
import { Workspace } from '../../src/modules/workspaces/workspace.model.js';
import { Enquiry } from '../../src/modules/enquiries/enquiry.model.js';
import { Task } from '../../src/modules/tasks/task.model.js';
import { Execution } from '../../src/modules/executions/execution.model.js';
import { Workflow } from '../../src/modules/workflows/workflow.model.js';
import { User } from '../../src/modules/users/user.model.js';

const TEST_DB_URI = env.MONGODB_URI || 'mongodb://localhost:27017/flowmind';

test.before(async () => {
    if (mongoose.connection.readyState === 0) {
        await mongoose.connect(TEST_DB_URI);
    }
});

test.after(async () => {
    if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
    }
});

test('DASHBOARD: Overview calculates correct KPI counts and trends', async () => {
    const ws = new mongoose.Types.ObjectId();
    const user = new mongoose.Types.ObjectId();

    // Create 3 enquiries: 2 in current period (1 automated), 1 in previous period
    const now = new Date();
    const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
    const tenDaysAgo = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);

    await Enquiry.create([
        { workspaceId: ws, name: 'E1', email: 'e1@test.com', message: 'M1', category: 'Sales', isAutomated: true, createdAt: twoDaysAgo },
        { workspaceId: ws, name: 'E2', email: 'e2@test.com', message: 'M2', category: 'Support', isAutomated: false, createdAt: twoDaysAgo },
        { workspaceId: ws, name: 'E3', email: 'e3@test.com', message: 'M3', category: 'Delivery', isAutomated: true, createdAt: tenDaysAgo }
    ]);

    // Create 3 tasks: 2 open, 1 done
    await Task.create([
        { workspaceId: ws, title: 'T1', status: 'todo', priority: 'urgent' },
        { workspaceId: ws, title: 'T2', status: 'in_progress', priority: 'medium' },
        { workspaceId: ws, title: 'T3', status: 'done', priority: 'low' }
    ]);

    // Create 2 executions: 1 failed in current period, 1 completed
    const wf = await Workflow.create({
        workspaceId: ws,
        createdBy: user,
        title: 'Dash Test WF'
    });

    await Execution.create([
        { workspaceId: ws, workflowId: wf._id, status: 'failed', durationMs: 500, createdAt: twoDaysAgo },
        { workspaceId: ws, workflowId: wf._id, status: 'completed', durationMs: 200, createdAt: twoDaysAgo }
    ]);

    const overview = await dashboardService.getOverview(ws.toString(), '7d');

    assert.strictEqual(overview.cards.totalEnquiries.value, 2, 'Should count 2 enquiries in last 7 days');
    assert.strictEqual(overview.cards.automated.value, 1, 'Should count 1 automated enquiry in last 7 days');
    assert.strictEqual(overview.cards.pendingTasks.value, 2, 'Should count 2 pending tasks (excluding done)');
    assert.strictEqual(overview.cards.pendingTasks.urgentCount, 1, 'Should report 1 urgent task');
    assert.strictEqual(overview.cards.failedRuns.value, 1, 'Should count 1 failed run');

    // Clean up
    await Enquiry.deleteMany({ workspaceId: ws });
    await Task.deleteMany({ workspaceId: ws });
    await Execution.deleteMany({ workspaceId: ws });
    await Workflow.deleteMany({ _id: wf._id });
});

test('DASHBOARD: Enquiry breakdown reconciles categories with total count', async () => {
    const ws = new mongoose.Types.ObjectId();
    const now = new Date();

    await Enquiry.create([
        { workspaceId: ws, name: 'E1', email: 'e1@test.com', message: 'M1', category: 'Sales', createdAt: now },
        { workspaceId: ws, name: 'E2', email: 'e2@test.com', message: 'M2', category: 'Sales', createdAt: now },
        { workspaceId: ws, name: 'E3', email: 'e3@test.com', message: 'M3', category: 'Support', createdAt: now },
        { workspaceId: ws, name: 'E4', email: 'e4@test.com', message: 'M4', category: 'Delivery', createdAt: now }
    ]);

    const breakdown = await dashboardService.getEnquiryBreakdown(ws.toString(), '7d');

    assert.strictEqual(breakdown.totalEnquiries, 4);
    const salesCat = breakdown.categories.find(c => c.name === 'Sales');
    const supportCat = breakdown.categories.find(c => c.name === 'Support');
    const deliveryCat = breakdown.categories.find(c => c.name === 'Delivery');

    assert.strictEqual(salesCat.count, 2);
    assert.strictEqual(salesCat.percentage, 50);
    assert.strictEqual(supportCat.count, 1);
    assert.strictEqual(supportCat.percentage, 25);
    assert.strictEqual(deliveryCat.count, 1);
    assert.strictEqual(deliveryCat.percentage, 25);

    await Enquiry.deleteMany({ workspaceId: ws });
});

test('DASHBOARD: Enquiries trend returns continuous daily intervals with zero padding', async () => {
    const ws = new mongoose.Types.ObjectId();
    const trend = await dashboardService.getEnquiriesTrend(ws.toString(), '7d');

    assert.ok(Array.isArray(trend));
    assert.ok(trend.length >= 7, 'Should produce at least 7 days of buckets');
    assert.strictEqual(trend[0].sales, 0);
    assert.strictEqual(trend[0].total, 0);
});
