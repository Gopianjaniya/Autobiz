import React from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Home, MessageSquare, CheckSquare, LayoutGrid, MessageCircle, LogOut } from "lucide-react";
import { useAuthStore } from "../../store/authStore.js";
import { dashboardApi } from "../dashboard/dashboard.api.js";
import { chatApi } from "../chat/chat.api.js";
import { DutyStatusPill } from "./DutyStatusPill.jsx";
import { BrandLogo } from "../../components/common/BrandLogo.jsx";

/**
 * Compact mobile header (`< 768px`) for employee users:
 * AutoBiz logo on the left, live Duty Status toggle pill + sign out on the right.
 */
export const EmployeeMobileHeader = () => {
  const navigate = useNavigate();
  const { logout } = useAuthStore();

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <header className="md:hidden sticky top-0 z-30 bg-side/95 backdrop-blur-md border-b border-border px-4 h-14 flex items-center justify-between gap-2">
      <Link to="/employee/dashboard" className="flex items-center shrink-0" aria-label="AutoBiz home">
        <BrandLogo size="sm" to={null} />
      </Link>

      <div className="flex items-center gap-2">
        <DutyStatusPill />
        <button
          type="button"
          onClick={handleLogout}
          title="Sign out"
          aria-label="Sign out"
          className="p-2 rounded-lg bg-surface border border-border text-ink-secondary hover:text-status-danger hover:border-[rgba(225,29,72,0.4)] transition-colors"
        >
          <LogOut className="w-4 h-4" strokeWidth={1.5} />
        </button>
      </div>
    </header>
  );
};

/**
 * Fixed 5-tab mobile bottom navigation (`< 768px`) for employee users:
 * Home, Enquiries, Tasks, Catalog, WhatsApp.
 */
export const EmployeeMobileBottomNav = () => {
  const { currentWorkspace, workspace } = useAuthStore();
  const activeWs = currentWorkspace || workspace;
  const activeWsId = activeWs?._id || activeWs?.id;

  const { data: badgesRes } = useQuery({
    queryKey: ["sidebar-badges", activeWsId],
    queryFn: () => dashboardApi.getSidebarBadges(),
    enabled: !!activeWsId,
    refetchInterval: 15000,
  });

  const { data: waThreadsRes } = useQuery({
    queryKey: ["wa-threads", activeWsId, "badge"],
    queryFn: () => chatApi.getThreads(),
    enabled: !!activeWsId,
    refetchInterval: 15000,
  });

  const badges = badgesRes?.data || badgesRes || {};
  const enquiriesCount = badges.enquiries || 0;
  const tasksCount = badges.tasks || 0;
  const waUnreadCount = (waThreadsRes?.data || waThreadsRes || {}).unreadTotal || 0;

  const tabs = [
    { label: "Home", path: "/employee/dashboard", icon: Home, badge: 0 },
    { label: "Enquiries", path: "/employee/enquiries", icon: MessageSquare, badge: enquiriesCount },
    { label: "Tasks", path: "/employee/tasks", icon: CheckSquare, badge: tasksCount },
    { label: "Catalog", path: "/employee/products", icon: LayoutGrid, badge: 0 },
    { label: "WhatsApp", path: "/employee/whatsapp", icon: MessageCircle, badge: waUnreadCount },
  ];

  return (
    <nav
      aria-label="Employee mobile navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-side/95 backdrop-blur-md border-t border-border px-1.5 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      <div className="grid grid-cols-5 gap-1 max-w-md mx-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <NavLink
              key={tab.path}
              to={tab.path}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center gap-1 py-1 rounded-lg transition-colors duration-150 ${
                  isActive ? "text-accent-text" : "text-ink-secondary hover:text-ink-text"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <div
                    className={`relative w-9 h-7 rounded-lg flex items-center justify-center transition-colors duration-150 ${
                      isActive ? "bg-accentSoft text-accent-text" : "bg-transparent"
                    }`}
                  >
                    <Icon className="w-4 h-4" strokeWidth={isActive ? 2 : 1.5} />
                    {tab.badge > 0 && (
                      <span className="absolute -top-1 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-accent-solid text-onAccent text-[10px] font-semibold font-mono tabular flex items-center justify-center">
                        {tab.badge > 99 ? "99+" : tab.badge}
                      </span>
                    )}
                  </div>
                  <span className={`text-[11px] leading-none ${isActive ? "font-semibold text-accent-text" : "font-normal"}`}>
                    {tab.label}
                  </span>
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
};
