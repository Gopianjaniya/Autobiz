/**
 * Centralized Role-Based Navigation Resolver for AutoBiz
 * Enforces production routing rules across Landing Page, Login, Register, and Route Guards.
 */

export const getSafeRedirectUrl = (url, fallback = '/dashboard') => {
    if (!url || typeof url !== 'string') return fallback;
    const trimmed = url.trim();
    // Prevent open redirects: must start with single slash, no double slashes, no scheme
    if (/^\/[a-zA-Z0-9_\-\/?&=#%]*$/.test(trimmed) && !trimmed.startsWith('//')) {
        return trimmed;
    }
    return fallback;
};

export const resolveUserDestination = ({
    isAuthenticated,
    user,
    workspaces = [],
    currentWorkspace,
    intendedRedirect
}) => {
    // 1. Logged-out visitor -> Login
    if (!isAuthenticated || !user) {
        const safeReturn = intendedRedirect ? encodeURIComponent(getSafeRedirectUrl(intendedRedirect)) : '';
        return safeReturn ? `/login?redirect=${safeReturn}` : '/login';
    }

    // 8. Pending employee invitation flow
    const pendingInviteToken = localStorage.getItem('flowmind_pending_invite_token');
    if (pendingInviteToken) {
        return `/invite/${pendingInviteToken}`;
    }

    const userRole = (user.role || 'member').toLowerCase();
    const activeRole = (currentWorkspace?.role || userRole).toLowerCase();
    const isOwner = userRole === 'owner' || activeRole === 'owner';
    const isEmployee = !isOwner && userRole === 'employee';
    const activeWorkspaces = (workspaces && workspaces.length > 0)
        ? workspaces
        : (currentWorkspace ? [currentWorkspace] : []);

    // Employees are strictly routed to their own dashboard — never an owner URL.
    if (isEmployee) {
        return '/employee/dashboard';
    }

    // Flow 6 / Flow 2: Owner with incomplete setup -> Company Setup ka remaining step
    const isIncomplete = localStorage.getItem('flowmind_onboarding_incomplete') === 'true';
    if (isOwner && isIncomplete) {
        return '/onboarding';
    }

    // 10. User has no organizations
    if (activeWorkspaces.length === 0) {
        if (isOwner) {
            return '/onboarding';
        }
        return '/select-organization';
    }

    // 9. Multiple organizations and no active organization selected -> Organization Selection
    if (activeWorkspaces.length > 1 && !currentWorkspace) {
        return '/select-organization';
    }

    // 2. If valid safe custom destination requested (e.g. ?redirect=/enquiries), honor it
    if (intendedRedirect && intendedRedirect !== '/dashboard') {
        const safeTarget = getSafeRedirectUrl(intendedRedirect);
        if (safeTarget !== '/login' && safeTarget !== '/register') {
            // 11. Employees should never be redirected to Owner-only onboarding
            if (safeTarget === '/onboarding' && !isOwner) {
                return '/dashboard';
            }
            return safeTarget;
        }
    }

    // 4, 5, 6, 7. Standard role destination -> /dashboard (which renders role-tailored view)
    return '/dashboard';
};