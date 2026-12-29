import React from "react";
import { Navigate, Outlet } from "react-router-dom";
import { useAuthStore } from "../../store/authStore.js";

/**
 * Role guard for route groups.
 * allow="owner"  -> employees are bounced to /employee/dashboard
 * allow="employee" -> owners/admins are bounced to /dashboard
 */
export const RoleRoute = ({ allow = "owner" }) => {
  const { user, currentWorkspace } = useAuthStore();
  const userRole = (user?.role || "").toLowerCase();
  const wsRole = (currentWorkspace?.role || "").toLowerCase();
  const isEmployee = userRole === "employee";
  const isOwner = userRole === "owner" || userRole === "admin" || wsRole === "owner";

  if (allow === "owner" && isEmployee) {
    return <Navigate to="/employee/dashboard" replace />;
  }
  if (allow === "employee" && !isEmployee) {
    return <Navigate to="/dashboard" replace />;
  }
  return <Outlet />;
};
