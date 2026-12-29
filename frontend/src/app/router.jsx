import React from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";
import { MainLayout } from "../components/layout/MainLayout.jsx";
import { AuthLayout } from "../components/layout/AuthLayout.jsx";
import { ProtectedRoute } from "../components/guards/ProtectedRoute.jsx";
import { RoleRoute } from "../components/guards/RoleRoute.jsx";
import { GuestRoute } from "../components/guards/GuestRoute.jsx";
import { useAuthStore } from "../store/authStore.js";

// Landing Page
import { LandingPage } from "../features/landing/LandingPage.jsx";

// Auth Pages
import { LoginPage } from "../features/auth/pages/LoginPage.jsx";
import { RegisterPage } from "../features/auth/pages/RegisterPage.jsx";
import { ForgotPasswordPage } from "../features/auth/pages/ForgotPasswordPage.jsx";
import { ResetPasswordPage } from "../features/auth/pages/ResetPasswordPage.jsx";
import { VerifyEmailPage } from "../features/auth/pages/VerifyEmailPage.jsx";
import { AcceptInvitationPage } from "../features/auth/pages/AcceptInvitationPage.jsx";
import { CompanyJoinPage } from "../features/auth/pages/CompanyJoinPage.jsx";
import { ApprovalPendingPage } from "../features/auth/pages/ApprovalPendingPage.jsx";

// Workspaces & Onboarding
import { OnboardingPage } from "../features/onboarding/OnboardingPage.jsx";
import { OrganizationSelectPage } from "../features/workspaces/OrganizationSelectPage.jsx";

// Features
import { WorkflowsPage } from "../features/workflows/pages/WorkflowsPage.jsx";
import { WorkflowBuilderPage } from "../features/workflows/pages/WorkflowBuilderPage.jsx";
import { ExecutionsPage } from "../features/executions/ExecutionsPage.jsx";
import { AnalyticsPage } from "../features/analytics/AnalyticsPage.jsx";
import { NotificationsPage } from "../features/notifications/NotificationsPage.jsx";
import { StorefrontPage } from "../features/store/StorefrontPage.jsx";
import {
  ModelDashboardPage,
  ModelEnquiriesPage,
  ModelTasksPage,
  ModelProductsPage,
  ModelAIAssistantPage,
  ModelIntegrationsPage,
  ModelTeamPage,
  ModelSettingsPage,
} from "../features/modelpages/ModelPages.jsx";
import { EmployeeDashboardPage } from "../features/employee/EmployeeDashboardPage.jsx";
import { EmployeeProductsPage } from "../features/employee/EmployeeProductsPage.jsx";
import { WhatsAppInboxPage } from "../features/chat/WhatsAppInboxPage.jsx";

/** Root is always public for logged-out visitors. Authenticated users go to their role dashboard. */
const HomeRoute = () => {
  const { user, token, currentWorkspace, isBootstrapped } = useAuthStore();
  // Never guard the landing page: show it for guests and while a persisted
  // token is still being verified. Only a verified session redirects.
  if (!isBootstrapped || !user || !token) {
    return <LandingPage />;
  }
  const userRole = (user.role || "").toLowerCase();
  const wsRole = (currentWorkspace?.role || "").toLowerCase();
  const isEmployee = userRole === "employee";
  const isOwner = userRole === "owner" || userRole === "admin" || wsRole === "owner";
  if (isEmployee) return <Navigate to="/employee/dashboard" replace />;
  if (isOwner) return <Navigate to="/dashboard" replace />;
  return <Navigate to="/dashboard" replace />;
};

export const router = createBrowserRouter([
  // Root: guests see the public landing page, signed-in users land on their dashboard
  {
    path: "/",
    element: <HomeRoute />,
  },

  // Employee Invitation Verification & Join Flow (Accessible to guest or logged in)
  {
    path: "/employee/join",
    element: <AcceptInvitationPage />,
  },
  {
    path: "/employee/join/:slug",
    element: <CompanyJoinPage />,
  },
  {
    path: "/invite/:token",
    element: <AcceptInvitationPage />,
  },
  // QR Code & Company Direct Join Portal
  {
    path: "/company/:slug/join",
    element: <CompanyJoinPage />,
  },
  {
    path: "/join/:slug",
    element: <CompanyJoinPage />,
  },
  {
    path: "/approval-pending",
    element: <ApprovalPendingPage />,
  },

  // Public Product Catalog / Storefront (NO customer login required)
  {
    path: "/store/:orgSlug",
    element: <StorefrontPage />,
  },

  // Guest Routes (Auth)
  {
    element: <GuestRoute />,
    children: [
      {
        element: <AuthLayout />,
        children: [
          { path: "/login", element: <LoginPage /> },
          { path: "/register", element: <RegisterPage /> },
          { path: "/forgot-password", element: <ForgotPasswordPage /> },
          { path: "/reset-password", element: <ResetPasswordPage /> },
          { path: "/verify-email", element: <VerifyEmailPage /> },
        ],
      },
    ],
  },

  // Protected App Routes
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <RoleRoute allow="owner" />,
        children: [
          // Flow 2 & 6: Company Setup / Onboarding (owner only)
          { path: "/onboarding", element: <OnboardingPage /> },
          // Flow 7: Logged-in owner, multiple organizations
          { path: "/select-organization", element: <OrganizationSelectPage /> },
        ],
      },
      {
        element: <MainLayout />,
        children: [
          // Owner / Admin only modules
          {
            element: <RoleRoute allow="owner" />,
            children: [
              { path: "/dashboard", element: <ModelDashboardPage /> },
              { path: "/enquiries", element: <ModelEnquiriesPage /> },
              { path: "/whatsapp-inbox", element: <WhatsAppInboxPage /> },
              { path: "/tasks", element: <ModelTasksPage /> },
              { path: "/products", element: <ModelProductsPage /> },
              { path: "/products-services", element: <ModelProductsPage /> },
              { path: "/ai", element: <ModelAIAssistantPage /> },
              { path: "/ai-assistant", element: <ModelAIAssistantPage /> },
              { path: "/integrations", element: <ModelIntegrationsPage /> },
              { path: "/team", element: <ModelTeamPage /> },
              { path: "/settings", element: <ModelSettingsPage /> },

              // Legacy deep links kept for bookmarks (not in sidebar)
              { path: "/workflows", element: <WorkflowsPage /> },
              { path: "/workflows/new", element: <WorkflowBuilderPage /> },
              { path: "/workflows/:id/builder", element: <WorkflowBuilderPage /> },
              { path: "/executions", element: <ExecutionsPage /> },
              { path: "/analytics", element: <AnalyticsPage /> },
              { path: "/notifications", element: <NotificationsPage /> },
            ],
          },
          // Employee-only workspace
          {
            element: <RoleRoute allow="employee" />,
            children: [
              { path: "/employee/dashboard", element: <EmployeeDashboardPage /> },
              { path: "/employee/enquiries", element: <ModelEnquiriesPage /> },
              { path: "/employee/whatsapp", element: <WhatsAppInboxPage /> },
              { path: "/employee/tasks", element: <ModelTasksPage /> },
              { path: "/employee/products", element: <EmployeeProductsPage /> },
            ],
          },
        ],
      },
    ],
  },

  // Fallback
  {
    path: "*",
    element: <Navigate to="/" replace />,
  },
]);
