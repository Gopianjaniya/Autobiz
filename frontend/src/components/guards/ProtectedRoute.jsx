import React from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuthStore } from "../../store/authStore.js";
import { getSafeRedirectUrl } from "../../utils/navigationResolver.js";

export const ProtectedRoute = () => {
  const { isAuthenticated, user, token, currentWorkspace, isBootstrapped } = useAuthStore();
  const location = useLocation();

  // Still verifying a persisted token — avoid bouncing to /login prematurely.
  if (!isBootstrapped || (token && !user)) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-border2 border-t-accent animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated || !user || !token) {
    const returnPath = getSafeRedirectUrl(location.pathname + location.search);
    const redirectQuery =
      returnPath && returnPath !== "/" && returnPath !== "/dashboard"
        ? `?redirect=${encodeURIComponent(returnPath)}`
        : "";
    return <Navigate to={`/login${redirectQuery}`} replace />;
  }

  // Requirement 11: Never redirect employees to Owner-only onboarding
  const isOwner = user?.role === "owner" || user?.role === "admin" || currentWorkspace?.role === "owner";
  if (location.pathname === "/onboarding" && !isOwner) {
    return <Navigate to={user?.role === "employee" ? "/approval-pending" : "/dashboard"} replace />;
  }

  // Employees with a pending join request (no active membership) cannot access ANY dashboard route.
  // They must wait for the Owner to approve their request first.
  const isEmployee = user?.role === "employee";
  if (isEmployee && !currentWorkspace) {
    const pending = localStorage.getItem("flowmind_pending_approval");
    if (!pending) {
      localStorage.setItem(
        "flowmind_pending_approval",
        JSON.stringify({
          workspaceName: user?.organization?.name || "Company",
          requestedCategory: user?.department || "Sales",
        })
      );
    }
    return <Navigate to="/approval-pending" replace />;
  }

  return <Outlet />;
};
