import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../src/config/env.js';
import { User } from '../src/modules/users/user.model.js';
import { Workspace } from '../src/modules/workspaces/workspace.model.js';
import { Membership } from '../src/modules/workspaces/membership.model.js';
import { Invitation, hashInvitationToken } from '../src/modules/invitations/invitation.model.js';
import { Workflow } from '../src/modules/workflows/workflow.model.js';
import { Product } from '../src/modules/products/product.model.js';
import { Task } from '../src/modules/tasks/task.model.js';
import { Enquiry } from '../src/modules/enquiries/enquiry.model.js';
import { Execution } from '../src/modules/executions/execution.model.js';
import { Notification } from '../src/modules/notifications/notification.model.js';
import { Integration } from '../src/modules/integrations/integration.model.js';

async function seedOrganizationData({ owner, workspace, hashedPassword }) {
  // Storefront defaults
  workspace.storeSettings = {
    storeEnabled: true,
    tagline: workspace.storeSettings?.tagline || 'Quality Home Appliances & Electronics',
    location: workspace.storeSettings?.location || 'Indore, Madhya Pradesh',
    logoUrl: workspace.storeSettings?.logoUrl || '',
    whatsappNumber: workspace.storeSettings?.whatsappNumber || '+919876543210'
  };
  await workspace.save();

  await Membership.findOneAndUpdate(
    { workspaceId: workspace._id, userId: owner._id },
    {
      workspaceId: workspace._id,
      userId: owner._id,
      role: 'owner',
      category: 'Operations',
      permissions: ['*'],
      membershipStatus: 'active'
    },
    { upsert: true, new: true }
  );

  // 1. Department Staff (Sales, Support, Delivery)
  const suffix = workspace.slug === 'test-workspace-9581' ? 'autobiz.demo' : `${workspace.slug}.demo`;
  const staffSpecs = [
    { name: 'Rohan Sharma', email: `rohan.sales@${suffix}`, phone: '+91 98260 11101', category: 'Sales' },
    { name: 'Vijay Verma', email: `vijay.support@${suffix}`, phone: '+91 98260 11102', category: 'Support' },
    { name: 'Priya Nair', email: `priya.delivery@${suffix}`, phone: '+91 98260 11103', category: 'Delivery' }
  ];

  const staffByDept = {};
  for (const s of staffSpecs) {
    let empUser = await User.findOne({ email: s.email });
    if (!empUser) {
      empUser = await User.create({
        name: s.name,
        email: s.email,
        phone: s.phone,
        password: hashedPassword,
        role: 'employee',
        status: 'active',
        isEmailVerified: true
      });
    } else {
      empUser.name = s.name;
      empUser.role = 'employee';
      empUser.status = 'active';
      await empUser.save();
    }

    await Membership.findOneAndUpdate(
      { workspaceId: workspace._id, userId: empUser._id },
      {
        workspaceId: workspace._id,
        userId: empUser._id,
        role: 'employee',
        category: s.category,
        permissions: ['enquiries:view', 'enquiries:update_status', 'tasks:view', 'tasks:manage'],
        membershipStatus: 'active'
      },
      { upsert: true, new: true }
    );

    const rawInviteToken = uuidv4();
    await Invitation.findOneAndUpdate(
      { workspaceId: workspace._id, email: s.email },
      {
        workspaceId: workspace._id,
        name: s.name,
        email: s.email,
        department: s.category,
        category: s.category,
        role: s.category.toLowerCase(),
        tokenHash: hashInvitationToken(rawInviteToken),
        status: 'accepted',
        invitedBy: owner._id,
        acceptedBy: empUser._id,
        acceptedAt: new Date(),
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      },
      { upsert: true }
    );

    staffByDept[s.category] = empUser;
  }

  // 2. Products (preserve existing if already added, otherwise insert defaults)
  let products = await Product.find({ workspaceId: workspace._id }).lean();
  if (products.length === 0) {
    products = await Product.insertMany([
      {
        workspaceId: workspace._id,
        name: 'Voltas 1.5 Ton 3 Star Split AC',
        description: 'Energy efficient 1.5 Ton split AC with copper condenser and turbo cooling.',
        price: 32999,
        currency: 'INR',
        category: 'Air Conditioners',
        stockStatus: 'in_stock',
        isAvailable: true,
        isActive: true
      },
      {
        workspaceId: workspace._id,
        name: 'Smart LED TV 43 inch',
        description: '4K Ultra HD Smart LED TV with Dolby Audio and built-in Wi-Fi.',
        price: 18499,
        currency: 'INR',
        category: 'Electronics',
        stockStatus: 'in_stock',
        isAvailable: true,
        isActive: true
      },
      {
        workspaceId: workspace._id,
        name: 'Double Door Fridge',
        description: '253L Frost-Free convertible refrigerator with inverter compressor.',
        price: 24999,
        currency: 'INR',
        category: 'Refrigerators',
        stockStatus: 'in_stock',
        isAvailable: true,
        isActive: true
      },
      {
        workspaceId: workspace._id,
        name: 'Microwave Oven 20L',
        description: '20L Solo Microwave Oven with auto-cook menu and defrost.',
        price: 8999,
        currency: 'INR',
        category: 'Appliances',
        stockStatus: 'in_stock',
        isAvailable: true,
        isActive: true
      }
    ]);
  }

  const pickProd = (kw, fallbackIdx = 0) =>
    products.find((p) => p.name.toLowerCase().includes(kw)) || products[fallbackIdx] || products[0];
  const acProd = pickProd('voltas', 0);
  const tvProd = pickProd('tv', 1);
  const fridgeProd = pickProd('fridge', 2);
  const ovenProd = pickProd('microwave', 3);

  // 3. Reset & seed Enquiries, Tasks, Workflows, Executions, Notifications, Integrations
  await Promise.all([
    Workflow.deleteMany({ workspaceId: workspace._id }),
    Enquiry.deleteMany({ workspaceId: workspace._id }),
    Task.deleteMany({ workspaceId: workspace._id }),
    Execution.deleteMany({ workspaceId: workspace._id }),
    Notification.deleteMany({ workspaceId: workspace._id }),
    Integration.deleteMany({ workspaceId: workspace._id })
  ]);

  const workflows = await Workflow.create([
    {
      workspaceId: workspace._id,
      title: 'Customer Support Automation',
      description: 'New enquiry -> AI classification -> Assign team -> Auto-confirmation',
      status: 'active',
      nodes: [
        { id: 'node_1', type: 'trigger', title: 'New Customer Enquiry Webhook', actionType: 'webhook', position: { x: 100, y: 150 } },
        { id: 'node_2', type: 'action', title: 'AI Classifier (GPT-4o)', actionType: 'ai_generate', position: { x: 350, y: 150 } },
        { id: 'node_3', type: 'condition', title: 'Check Priority Level', position: { x: 600, y: 150 } },
        { id: 'node_4', type: 'action', title: 'Send Email Confirmation', actionType: 'send_email', position: { x: 850, y: 100 } },
        { id: 'node_5', type: 'action', title: 'Create Escalation Task', actionType: 'create_task', position: { x: 850, y: 220 } }
      ],
      edges: [
        { id: 'e1', source: 'node_1', target: 'node_2' },
        { id: 'e2', source: 'node_2', target: 'node_3' },
        { id: 'e3', source: 'node_3', target: 'node_4' },
        { id: 'e4', source: 'node_3', target: 'node_5' }
      ]
    },
    {
      workspaceId: workspace._id,
      title: 'Order Confirmation & Tracking',
      description: 'Ingest store order -> AI validation -> Send instant WhatsApp update',
      status: 'active',
      nodes: [
        { id: 'node_1', type: 'trigger', title: 'Store Order Ingestion', actionType: 'webhook', position: { x: 100, y: 150 } },
        { id: 'node_2', type: 'action', title: 'Generate Tracking Link', actionType: 'custom', position: { x: 380, y: 150 } },
        { id: 'node_3', type: 'action', title: 'WhatsApp Notification', actionType: 'send_whatsapp', position: { x: 650, y: 150 } }
      ],
      edges: [
        { id: 'e1', source: 'node_1', target: 'node_2' },
        { id: 'e2', source: 'node_2', target: 'node_3' }
      ]
    }
  ]);

  await Task.create([
    {
      workspaceId: workspace._id,
      title: 'Update showroom festival price board',
      description: 'Refresh Split AC and Smart LED TV offer tags at the main counter.',
      department: 'Sales',
      priority: 'medium',
      status: 'pending',
      assignedTo: staffByDept.Sales._id,
      dueDate: new Date(Date.now() + 12 * 60 * 60 * 1000)
    },
    {
      workspaceId: workspace._id,
      title: 'Restock AC copper pipe & service kit',
      description: 'Verified spare parts stock for technician service visits.',
      department: 'Support',
      priority: 'low',
      status: 'done',
      completedAt: new Date(Date.now() - 4 * 60 * 60 * 1000),
      assignedTo: staffByDept.Support._id,
      dueDate: new Date(Date.now() - 10 * 60 * 60 * 1000)
    },
    {
      workspaceId: workspace._id,
      title: 'Morning delivery van fuel & route check',
      description: 'Completed Palasia & Vijay Nagar delivery route checklist.',
      department: 'Delivery',
      priority: 'medium',
      status: 'done',
      completedAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
      assignedTo: staffByDept.Delivery._id,
      dueDate: new Date(Date.now() - 6 * 60 * 60 * 1000)
    }
  ]);

  await Enquiry.create([
    {
      workspaceId: workspace._id,
      name: 'Amit Verma',
      email: 'amit.verma@example.com',
      phone: '+919826044120',
      subject: `Quick Inquiry: ${acProd?.name || 'Voltas AC'}`,
      message: `Hi, I am interested in the ${acProd?.name || 'Voltas AC'}. Please share the best price with installation.`,
      source: 'website',
      category: 'Sales',
      classificationStatus: 'classified',
      priority: 'high',
      status: 'new',
      isAutomated: true,
      assignedTo: staffByDept.Sales._id,
      metadata: {
        storeSlug: workspace.slug,
        productId: acProd ? String(acProd._id) : null,
        productName: acProd?.name,
        productPrice: acProd?.price
      },
      createdAt: new Date(Date.now() - 8 * 60 * 1000)
    },
    {
      workspaceId: workspace._id,
      name: 'Priya Patidar',
      email: 'priya.patidar@example.com',
      phone: '+919987011223',
      subject: `Product Enquiry: ${fridgeProd?.name || 'Double Door Fridge'}`,
      message: 'EMI option available hai kya Bajaj card par for Double Door Fridge?',
      source: 'whatsapp',
      category: 'Sales',
      classificationStatus: 'classified',
      priority: 'medium',
      status: 'in_progress',
      isAutomated: true,
      assignedTo: staffByDept.Sales._id,
      metadata: {
        storeSlug: workspace.slug,
        productId: fridgeProd ? String(fridgeProd._id) : null,
        productName: fridgeProd?.name,
        productPrice: fridgeProd?.price
      },
      createdAt: new Date(Date.now() - 35 * 60 * 1000)
    },
    {
      workspaceId: workspace._id,
      name: 'Karan Mehta',
      email: 'karan.mehta@example.com',
      phone: '+918877033445',
      subject: `Bulk Quote: ${ovenProd?.name || 'Microwave Oven 20L'}`,
      message: 'Bulk order for 10 microwave ovens and 5 split ACs in our new office. Need corporate quote.',
      source: 'website',
      category: 'Sales',
      classificationStatus: 'classified',
      priority: 'urgent',
      status: 'resolved',
      resolvedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
      isAutomated: true,
      assignedTo: staffByDept.Sales._id,
      metadata: {
        storeSlug: workspace.slug,
        productId: ovenProd ? String(ovenProd._id) : null,
        productName: ovenProd?.name,
        productPrice: ovenProd?.price
      },
      createdAt: new Date(Date.now() - 30 * 60 * 60 * 1000)
    },
    {
      workspaceId: workspace._id,
      name: 'Rajesh Chouhan',
      email: 'rajesh.chouhan@example.com',
      phone: '+919009055667',
      subject: 'AC Servicing & Support Request',
      message: 'Kal subah 11 baje technician bhej dijiye Vijay Nagar. AC gas refill and cooling check needed.',
      source: 'whatsapp',
      category: 'Support',
      classificationStatus: 'classified',
      priority: 'high',
      status: 'in_progress',
      isAutomated: true,
      assignedTo: staffByDept.Support._id,
      metadata: {
        productId: acProd ? String(acProd._id) : null,
        productName: acProd?.name,
        productPrice: 599
      },
      createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000)
    },
    {
      workspaceId: workspace._id,
      name: 'Deepak Joshi',
      email: 'deepak.j@outlook.com',
      phone: '+919755012345',
      subject: 'Warranty Claim - TV Remote Issue',
      message: 'Smart LED TV remote sensor is not responding properly. Need replacement guidance.',
      source: 'email',
      category: 'Support',
      classificationStatus: 'classified',
      priority: 'medium',
      status: 'resolved',
      resolvedAt: new Date(Date.now() - 4 * 60 * 60 * 1000),
      isAutomated: true,
      assignedTo: staffByDept.Support._id,
      metadata: {
        productId: tvProd ? String(tvProd._id) : null,
        productName: tvProd?.name
      },
      createdAt: new Date(Date.now() - 18 * 60 * 60 * 1000)
    },
    {
      workspaceId: workspace._id,
      name: 'Sunita Jain',
      email: 'sunita.jain@example.com',
      phone: '+919425077889',
      subject: `Delivery Status: ${tvProd?.name || 'Smart LED TV 43 inch'}`,
      message: 'Smart LED TV 43 inch delivery kab hoga? Order confirm ho gaya tha.',
      source: 'website',
      category: 'Delivery',
      classificationStatus: 'classified',
      priority: 'medium',
      status: 'new',
      isAutomated: true,
      assignedTo: staffByDept.Delivery._id,
      metadata: {
        storeSlug: workspace.slug,
        productId: tvProd ? String(tvProd._id) : null,
        productName: tvProd?.name,
        productPrice: tvProd?.price
      },
      createdAt: new Date(Date.now() - 45 * 60 * 1000)
    }
  ]);

  await Execution.create([
    {
      workspaceId: workspace._id,
      workflowId: workflows[0]._id,
      triggerType: 'webhook',
      status: 'completed',
      durationMs: 1180,
      steps: [
        { nodeId: 'node_1', nodeTitle: 'New Customer Enquiry Webhook', status: 'completed', durationMs: 140 },
        { nodeId: 'node_2', nodeTitle: 'AI Classifier (GPT-4o)', status: 'completed', durationMs: 720 },
        { nodeId: 'node_3', nodeTitle: 'Check Priority Level', status: 'completed', durationMs: 30 },
        { nodeId: 'node_4', nodeTitle: 'Send Email Confirmation', status: 'completed', durationMs: 290 }
      ],
      createdAt: new Date(Date.now() - 15 * 60 * 1000)
    },
    {
      workspaceId: workspace._id,
      workflowId: workflows[1]._id,
      triggerType: 'webhook',
      status: 'completed',
      durationMs: 820,
      steps: [
        { nodeId: 'node_1', nodeTitle: 'Store Order Ingestion', status: 'completed', durationMs: 120 },
        { nodeId: 'node_2', nodeTitle: 'Generate Tracking Link', status: 'completed', durationMs: 250 },
        { nodeId: 'node_3', nodeTitle: 'WhatsApp Notification', status: 'completed', durationMs: 450 }
      ],
      createdAt: new Date(Date.now() - 45 * 60 * 1000)
    }
  ]);

  await Notification.create([
    {
      workspaceId: workspace._id,
      userId: owner._id,
      title: 'New Storefront Enquiry Received',
      message: 'Amit Verma enquired about Voltas 1.5 Ton 3 Star Split AC — auto-routed to Sales.',
      type: 'info',
      isRead: false,
      createdAt: new Date(Date.now() - 10 * 60 * 1000)
    },
    {
      workspaceId: workspace._id,
      userId: owner._id,
      title: 'Workflow Executed Successfully',
      message: 'Customer Support Automation routed incoming enquiries automatically.',
      type: 'workflow',
      isRead: false,
      createdAt: new Date(Date.now() - 20 * 60 * 1000)
    }
  ]);

  await Integration.create([
    {
      workspaceId: workspace._id,
      provider: 'custom_webhook',
      name: 'WhatsApp Cloud API',
      status: 'connected',
      encryptedCredentials: 'enc_token_whatsapp_cloud_api',
      metadata: { phone: '+91 98765 43210', verified: true }
    },
    {
      workspaceId: workspace._id,
      provider: 'gmail',
      name: 'Google Workspace Gmail',
      status: 'connected',
      encryptedCredentials: 'enc_token_google_oauth2',
      metadata: { email: 'notifications@autobiz.ai' }
    }
  ]);
}

async function seed() {
  console.log('Connecting to MongoDB at:', env.MONGODB_URI);
  await mongoose.connect(env.MONGODB_URI);
  console.log('Connected to MongoDB successfully!');
  await Invitation.deleteMany({ tokenHash: null });

  const hashedPassword = await bcrypt.hash('Password123!', 10);

  // 1. Ensure primary user's organization ("test's Organization") is seeded
  let testOwner = await User.findOne({ email: 'test@gmail.com' });
  if (!testOwner) {
    testOwner = await User.create({
      name: 'test',
      email: 'test@gmail.com',
      password: await bcrypt.hash('123456', 10),
      role: 'owner',
      status: 'active',
      isEmailVerified: true
    });
  }
  let testWorkspace = await Workspace.findOne({ slug: 'test-workspace-9581' }) || await Workspace.findOne({ ownerId: testOwner._id });
  if (!testWorkspace) {
    testWorkspace = await Workspace.create({
      name: "test's Organization",
      slug: 'test-workspace-9581',
      ownerId: testOwner._id,
      plan: 'pro'
    });
  }
  await seedOrganizationData({ owner: testOwner, workspace: testWorkspace, hashedPassword });
  console.log(`Seeded organization: ${testWorkspace.name} (${testWorkspace.slug})`);

  // 2. Ensure AutoBiz Technologies demo workspace ("gp@gmail.com") is also seeded
  let gpOwner = await User.findOne({ email: 'gp@gmail.com' });
  if (!gpOwner) {
    gpOwner = await User.create({
      name: 'GP',
      email: 'gp@gmail.com',
      password: await bcrypt.hash('123456', 10),
      role: 'owner',
      status: 'active',
      isEmailVerified: true,
      preferences: { theme: 'dark', notifications: true }
    });
  }
  let gpWorkspace = await Workspace.findOne({ ownerId: gpOwner._id });
  if (!gpWorkspace) {
    gpWorkspace = await Workspace.create({
      name: 'AutoBiz Technologies',
      slug: 'flowmind-technologies',
      ownerId: gpOwner._id,
      plan: 'pro'
    });
  }
  await seedOrganizationData({ owner: gpOwner, workspace: gpWorkspace, hashedPassword });
  console.log(`Seeded organization: ${gpWorkspace.name} (${gpWorkspace.slug})`);

  console.log('Database seeding finished successfully!');
  await mongoose.disconnect();
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seeding failed with error:', err);
  process.exit(1);
});
