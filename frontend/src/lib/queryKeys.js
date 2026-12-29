export const QUERY_KEYS = {
    USER_PROFILE: ['user', 'profile'],
    WORKSPACES: ['workspaces'],
    WORKFLOWS: ['workflows'],
    WORKFLOW_DETAIL: (id) => ['workflows', id],
    EXECUTIONS: ['executions'],
    EXECUTION_DETAIL: (id) => ['executions', id],
    TASKS: ['tasks'],
    ENQUIRIES: ['enquiries'],
    INTEGRATIONS: ['integrations'],
    ANALYTICS: ['analytics'],
    NOTIFICATIONS: ['notifications'],
    AUDIT_LOGS: ['audit_logs'],
    INVITATIONS: ['invitations']
};