export const ROLES = {
    OWNER: 'owner',
    ADMIN: 'admin',
    MANAGER: 'manager',
    EDITOR: 'editor',
    EMPLOYEE: 'employee',
    MEMBER: 'member',
    VIEWER: 'viewer',
    SALES: 'sales',
    SUPPORT: 'support',
    DELIVERY: 'delivery'
};

export const PERMISSIONS = {
    // Workspaces
    WORKSPACE_UPDATE: 'workspace:update',
    WORKSPACE_DELETE: 'workspace:delete',
    WORKSPACE_INVITE: 'workspace:invite',

    // Workflows
    WORKFLOW_READ: 'workflow:read',
    WORKFLOW_CREATE: 'workflow:create',
    WORKFLOW_UPDATE: 'workflow:update',
    WORKFLOW_DELETE: 'workflow:delete',
    WORKFLOW_EXECUTE: 'workflow:execute',

    // AI & Integrations
    AI_CHAT: 'ai:chat',
    INTEGRATION_MANAGE: 'integration:manage',

    // Tasks & Enquiries
    TASK_MANAGE: 'task:manage',
    ENQUIRY_MANAGE: 'enquiry:manage',

    // Team management (invite / approve / deactivate / reactivate staff)
    TEAM_MANAGE: 'team:manage',

    // Products (granular)
    PRODUCT_VIEW: 'product:view',
    PRODUCT_CREATE: 'product:create',
    PRODUCT_UPDATE: 'product:update',
    PRODUCT_DELETE: 'product:delete',

    // Social media publishing
    SOCIAL_PUBLISH: 'social:publish',

    // Dashboard
    DASHBOARD_VIEW: 'dashboard:view',

    // Settings & Audit
    SETTINGS_MANAGE: 'settings:manage',
    AUDIT_VIEW: 'audit:view'
};

export const ROLE_PERMISSIONS = {
    [ROLES.OWNER]: Object.values(PERMISSIONS),
    [ROLES.ADMIN]: [
        PERMISSIONS.WORKSPACE_UPDATE,
        PERMISSIONS.WORKSPACE_INVITE,
        PERMISSIONS.TEAM_MANAGE,
        PERMISSIONS.PRODUCT_VIEW,
        PERMISSIONS.PRODUCT_CREATE,
        PERMISSIONS.PRODUCT_UPDATE,
        PERMISSIONS.PRODUCT_DELETE,
        PERMISSIONS.SOCIAL_PUBLISH,
        PERMISSIONS.WORKFLOW_READ,
        PERMISSIONS.WORKFLOW_CREATE,
        PERMISSIONS.WORKFLOW_UPDATE,
        PERMISSIONS.WORKFLOW_DELETE,
        PERMISSIONS.WORKFLOW_EXECUTE,
        PERMISSIONS.AI_CHAT,
        PERMISSIONS.INTEGRATION_MANAGE,
        PERMISSIONS.TASK_MANAGE,
        PERMISSIONS.ENQUIRY_MANAGE,
        PERMISSIONS.DASHBOARD_VIEW,
        PERMISSIONS.SETTINGS_MANAGE,
        PERMISSIONS.AUDIT_VIEW
    ],
    [ROLES.EDITOR]: [
        PERMISSIONS.PRODUCT_VIEW,
        PERMISSIONS.PRODUCT_CREATE,
        PERMISSIONS.PRODUCT_UPDATE,
        PERMISSIONS.WORKFLOW_READ,
        PERMISSIONS.WORKFLOW_CREATE,
        PERMISSIONS.WORKFLOW_UPDATE,
        PERMISSIONS.WORKFLOW_EXECUTE,
        PERMISSIONS.AI_CHAT,
        PERMISSIONS.TASK_MANAGE,
        PERMISSIONS.ENQUIRY_MANAGE,
        PERMISSIONS.DASHBOARD_VIEW
    ],
    [ROLES.MANAGER]: [
        PERMISSIONS.WORKSPACE_INVITE,
        PERMISSIONS.TEAM_MANAGE,
        PERMISSIONS.PRODUCT_VIEW,
        PERMISSIONS.PRODUCT_CREATE,
        PERMISSIONS.PRODUCT_UPDATE,
        PERMISSIONS.SOCIAL_PUBLISH,
        PERMISSIONS.WORKFLOW_READ,
        PERMISSIONS.WORKFLOW_EXECUTE,
        PERMISSIONS.AI_CHAT,
        PERMISSIONS.TASK_MANAGE,
        PERMISSIONS.ENQUIRY_MANAGE,
        PERMISSIONS.DASHBOARD_VIEW,
        PERMISSIONS.AUDIT_VIEW
    ],
    [ROLES.EMPLOYEE]: [
        PERMISSIONS.PRODUCT_VIEW,
        PERMISSIONS.AI_CHAT,
        PERMISSIONS.TASK_MANAGE,
        PERMISSIONS.ENQUIRY_MANAGE,
        PERMISSIONS.DASHBOARD_VIEW
    ],
    [ROLES.MEMBER]: [
        PERMISSIONS.PRODUCT_VIEW,
        PERMISSIONS.WORKFLOW_READ,
        PERMISSIONS.WORKFLOW_EXECUTE,
        PERMISSIONS.AI_CHAT,
        PERMISSIONS.TASK_MANAGE,
        PERMISSIONS.ENQUIRY_MANAGE,
        PERMISSIONS.DASHBOARD_VIEW,
        PERMISSIONS.AUDIT_VIEW
    ],
    [ROLES.VIEWER]: [
        PERMISSIONS.WORKFLOW_READ,
        PERMISSIONS.DASHBOARD_VIEW,
        PERMISSIONS.AUDIT_VIEW
    ],
    [ROLES.SALES]: [
        PERMISSIONS.PRODUCT_VIEW,
        PERMISSIONS.AI_CHAT,
        PERMISSIONS.TASK_MANAGE,
        PERMISSIONS.ENQUIRY_MANAGE,
        PERMISSIONS.DASHBOARD_VIEW
    ],
    [ROLES.SUPPORT]: [
        PERMISSIONS.PRODUCT_VIEW,
        PERMISSIONS.AI_CHAT,
        PERMISSIONS.TASK_MANAGE,
        PERMISSIONS.ENQUIRY_MANAGE,
        PERMISSIONS.DASHBOARD_VIEW
    ],
    [ROLES.DELIVERY]: [
        PERMISSIONS.PRODUCT_VIEW,
        PERMISSIONS.TASK_MANAGE,
        PERMISSIONS.ENQUIRY_MANAGE,
        PERMISSIONS.DASHBOARD_VIEW
    ]
};

export const hasPermission = (userRole, permission) => {
    if (!userRole) return false;
    const rolePermissions = ROLE_PERMISSIONS[userRole] || [];
    return rolePermissions.includes(permission);
};