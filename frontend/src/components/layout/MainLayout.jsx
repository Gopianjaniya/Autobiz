import React, { useEffect } from "react";
import { Outlet, Link, useLocation } from "react-router-dom";
import { Sidebar } from "./Sidebar.jsx";
import { Navbar } from "./Navbar.jsx";
import { BrandLogo } from "../common/BrandLogo.jsx";
import { useUIStore, applyThemeClass } from "../../store/uiStore.js";
import { useAuthStore } from "../../store/authStore.js";
import {
  EmployeeMobileHeader,
  EmployeeMobileBottomNav,
} from "../../features/employee/EmployeeMobileNav.jsx";
import { useWhatsAppSocket } from "../../features/chat/useWhatsAppSocket.js";

export const MainLayout = () => {
  const theme = useUIStore((s) => s.theme);
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  const isEmployee = (user?.role || "").toLowerCase() === "employee";
  const isInboxRoute =
    location.pathname === "/whatsapp-inbox" ||
    location.pathname === "/employee/whatsapp";

  useWhatsAppSocket();

  useEffect(() => {
    applyThemeClass(theme);
  }, [theme]);

  return (
    <div
      className={`flex bg-canvas text-ink-text font-sans selection:bg-accentSoft selection:text-ink-text ${
        isInboxRoute ? "min-h-screen md:h-screen md:overflow-hidden" : "min-h-screen"
      }`}
    >
      {/* Sidebar Navigation (hidden on mobile <768px for employees, replaced by bottom nav) */}
      {isEmployee ? (
        <div className="hidden md:flex shrink-0">
          <Sidebar />
        </div>
      ) : (
        <Sidebar />
      )}

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col min-w-0 ${
          isInboxRoute ? "h-dvh overflow-hidden md:h-screen" : ""
        }`}
      >
        {isEmployee ? (
          <>
            <EmployeeMobileHeader />
            <div className="hidden md:block shrink-0">
              <Navbar />
            </div>
          </>
        ) : (
          <Navbar />
        )}

        {/* Dynamic Route Content */}
        <main
          className={`flex-1 min-h-0 bg-canvas ${
            isInboxRoute
              ? `flex flex-col overflow-hidden p-0 md:p-4 lg:p-5 md:h-[calc(100vh-4rem)] ${
                  isEmployee ? "pb-[68px] md:pb-5" : ""
                }`
              : `p-4 sm:p-6 lg:p-8 overflow-y-auto ${isEmployee ? "pb-24 md:pb-8" : ""}`
          }`}
        >
          <Outlet />
        </main>

        {/* Fixed 5-Tab Mobile Bottom Navigation (<768px for employees) */}
        {isEmployee && <EmployeeMobileBottomNav />}

        {/* Clean App Footer (hidden on fixed-viewport WhatsApp Inbox routes) */}
        {!isInboxRoute && (
          <footer
            className={`bg-side border-t border-border px-6 lg:px-8 py-3.5 text-xs text-ink-muted mt-auto ${
              isEmployee ? "hidden md:block" : ""
            }`}
          >
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
              {/* Left: Brand & Status */}
              <div className="flex items-center gap-3">
                <BrandLogo size="xs" to={null} />
                <span className="text-border2">·</span>
                <div className="flex items-center gap-1.5 text-status-ok">
                  <span className="w-1.5 h-1.5 rounded-full bg-status-ok" />
                  <span>Operational</span>
                </div>
              </div>

              {/* Right: Quick Links & Copyright */}
              <div className="hidden sm:flex items-center gap-5 text-ink-secondary">
                <Link to="/ai-assistant" className="hover:text-ink-text transition-colors">
                  AI Assistant
                </Link>
                <Link to="/dashboard" className="hover:text-ink-text transition-colors">
                  Overview
                </Link>
                <Link to="/integrations" className="hover:text-ink-text transition-colors">
                  Integrations
                </Link>
                <span className="text-ink-muted">
                  © {new Date().getFullYear()} AutoBiz
                </span>
              </div>
            </div>
          </footer>
        )}
      </div>
    </div>
  );
};