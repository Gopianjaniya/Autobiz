
import React, { useState } from "react";
import { NavLink, Link, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "../../store/authStore.js";
import { useUIStore } from "../../store/uiStore.js";
import { BrandLogo } from "../common/BrandLogo.jsx";
import { dashboardApi } from "../../features/dashboard/dashboard.api.js";
import { chatApi } from "../../features/chat/chat.api.js";
import {
  Home,
  MessageSquare,
  MessageCircle,
  CheckSquare,
  Bot,
  Link as LinkIcon,
  Users,
  Settings as SettingsIcon,
  Package,
  LogOut,
  ChevronDown,
  Building2,
  Check,
  X,
} from "lucide-react";

export const Sidebar = () => {
  const { user, currentWorkspace, workspace, workspaces = [], setWorkspace, logout } = useAuthStore();
  const { sidebarOpen, toggleSidebar } = useUIStore();
  const location = useLocation();
  const activeWs = currentWorkspace || workspace;
  const [wsDropdownOpen, setWsDropdownOpen] = useState(false);

  const activeWsId = activeWs?._id || activeWs?.id;

  // Real backend sidebar badge metrics
  const { data: badgesRes } = useQuery({
    queryKey: ["sidebar-badges", activeWsId],
    queryFn: () => dashboardApi.getSidebarBadges(),
    enabled: !!activeWsId,
    refetchInterval: 15000,
  });

  const badges = badgesRes?.data || badgesRes || {};
  const enquiriesCount = badges.enquiries || 0;
  const tasksCount = badges.tasks || 0;

  const { data: waThreadsRes } = useQuery({
    queryKey: ["wa-threads", activeWsId, "badge"],
    queryFn: () => chatApi.getThreads(),
    enabled: !!activeWsId,
    refetchInterval: 15000,
  });
  const waUnreadCount = (waThreadsRes?.data || waThreadsRes || {}).unreadTotal || 0;

  const displayName = user?.name || (user?.email ? user.email.split("@")[0] : "User");
  const userInitials = (displayName?.[0] || "U").toUpperCase();
  const workspaceTitle = activeWs?.name || (user?.name ? `${user.name}'s Workspace` : "My Workspace");

  const rawRole = (user?.role || activeWs?.role || "owner").toLowerCase();

  const roleDisplayMap = {
    owner: "Owner",
    admin: "Admin",
    sales: "Sales Specialist",
    support: "Support Specialist",
    delivery: "Delivery Officer",
    editor: "Editor",
    member: "Team Member",
    viewer: "Viewer",
  };
  const userRole = roleDisplayMap[rawRole] || "Team Member";

  // Role-aware navigation: owners see the 8 admin modules; employees see only their own workspace.
  const isEmployee = rawRole === "employee";
  const ownerNavItems = [
    { label: "Dashboard", path: "/dashboard", icon: Home, section: "OPERATIONS" },
    {
      label: "Enquiries",
      path: "/enquiries",
      icon: MessageSquare,
      badge: enquiriesCount > 0 ? String(enquiriesCount) : null,
      section: "OPERATIONS",
    },
    {
      label: "WhatsApp Inbox",
      path: "/whatsapp-inbox",
      icon: MessageCircle,
      badge: waUnreadCount > 0 ? String(waUnreadCount) : null,
      showLiveDot: waUnreadCount === 0,
      section: "OPERATIONS",
    },
    {
      label: "Tasks",
      path: "/tasks",
      icon: CheckSquare,
      badge: tasksCount > 0 ? String(tasksCount) : null,
      section: "OPERATIONS",
    },
    { label: "Products & Services", path: "/products-services", icon: Package, section: "WORKSPACE" },
    { label: "AI Assistant", path: "/ai-assistant", icon: Bot, section: "WORKSPACE" },
    { label: "Integrations", path: "/integrations", icon: LinkIcon, section: "WORKSPACE" },
    { label: "Team", path: "/team", icon: Users, section: "WORKSPACE" },
    { label: "Settings", path: "/settings", icon: SettingsIcon, section: "WORKSPACE" },
  ];
  const employeeNavItems = [
    { label: "My Dashboard", path: "/employee/dashboard", icon: Home, section: "OPERATIONS" },
    {
      label: "My Enquiries",
      path: "/employee/enquiries",
      icon: MessageSquare,
      badge: enquiriesCount > 0 ? String(enquiriesCount) : null,
      section: "OPERATIONS",
    },
    {
      label: "WhatsApp Inbox",
      path: "/employee/whatsapp",
      icon: MessageCircle,
      badge: waUnreadCount > 0 ? String(waUnreadCount) : null,
      showLiveDot: waUnreadCount === 0,
      section: "OPERATIONS",
    },
    {
      label: "My Tasks",
      path: "/employee/tasks",
      icon: CheckSquare,
      badge: tasksCount > 0 ? String(tasksCount) : null,
      section: "OPERATIONS",
    },
    { label: "Product Catalog", path: "/employee/products", icon: Package, section: "OPERATIONS" },
  ];
  const navItems = isEmployee ? employeeNavItems : ownerNavItems;
  const navSections = Array.from(new Set(navItems.map((i) => i.section))).map((title) => ({
    title,
    items: navItems.filter((i) => i.section === title),
  }));

  const handleMobileNavClick = () => {
    if (window.innerWidth < 768 && sidebarOpen) {
      toggleSidebar();
    }
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {sidebarOpen && (
        <div
          onClick={toggleSidebar}
          className="fixed inset-0 bg-black/60 z-30 md:hidden backdrop-blur-2xs transition-opacity duration-200"
          aria-hidden="true"
        />
      )}

      {/* Main Sidebar */}
      <aside
        className={`w-64 ab-sidebar flex flex-col h-screen shrink-0 font-sans z-40 select-none transition-transform duration-200 ease-out md:translate-x-0 md:sticky md:top-0 fixed inset-y-0 left-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 flex items-center justify-between px-5 border-b ab-sidebar-divider">
          <Link
            to={user?.role === "employee" ? "/employee/dashboard" : "/dashboard"}
            onClick={handleMobileNavClick}
            className="flex items-center gap-2.5"
            aria-label="AutoBiz home"
          >
            <BrandLogo size="md" to={null} darkSurface />
          </Link>
          <button
            type="button"
            onClick={toggleSidebar}
            className="md:hidden p-1.5 ab-sidebar-action rounded-lg"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Dynamic Workspace Switcher Pill with Dropdown */}
        <div className="p-3.5 border-b ab-sidebar-divider relative">
          <button
            type="button"
            onClick={() => setWsDropdownOpen(!wsDropdownOpen)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl ab-sidebar-ws transition-colors duration-150 focus:outline-none"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-6 h-6 rounded-md ab-sidebar-ws-icon flex items-center justify-center shrink-0">
                <Building2 className="w-3.5 h-3.5" strokeWidth={1.5} />
              </div>
              <span className="text-xs font-medium truncate text-left">
                {workspaceTitle}
              </span>
            </div>
            <ChevronDown className="w-3.5 h-3.5 opacity-60 shrink-0" strokeWidth={1.5} />
          </button>

          {wsDropdownOpen && workspaces.length > 0 && (
            <div className="absolute left-3.5 right-3.5 mt-1.5 bg-surface border border-border rounded-2xl shadow-card p-1.5 z-50 space-y-1">
              <div className="text-[11px] font-medium text-ink-muted px-2 py-1">
                Workspaces
              </div>
              {workspaces.map((ws) => {
                const wsId = ws._id || ws.id;
                const isSelected = (activeWs?._id || activeWs?.id) === wsId;
                return (
                  <button
                    key={wsId}
                    type="button"
                    onClick={() => {
                      setWorkspace(ws);
                      setWsDropdownOpen(false);
                      window.location.reload();
                    }}
                    className={`w-full text-left px-2.5 py-1.5 text-xs rounded-lg transition-colors duration-150 flex items-center justify-between ${
                      isSelected
                        ? "bg-accentSoft text-accent-text font-medium"
                        : "text-ink-secondary hover:text-ink-text hover:bg-elevated"
                    }`}
                  >
                    <span className="truncate">{ws.name}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 shrink-0 text-accent-text" strokeWidth={1.5} />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-3">
          <div className="ab-sidebar-nav-shell space-y-3">
            {navSections.map((group) => (
              <div key={group.title} className="space-y-1">
                <div className="px-3 pt-1 pb-0.5 text-[10px] font-semibold tracking-wider uppercase ab-sidebar-section-label">
                  {group.title}
                </div>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      onClick={handleMobileNavClick}
                      className={() => {
                        const active =
                          item.path === "/dashboard"
                            ? location.pathname === "/" || location.pathname === "/dashboard"
                            : location.pathname === item.path;
                        return `flex items-center justify-between px-3 py-2 text-[13px] transition-all duration-150 ${
                          active ? "ab-sidebar-item-active" : "ab-sidebar-item"
                        }`;
                      }}
                    >
                      {() => {
                        const active =
                          item.path === "/dashboard"
                            ? location.pathname === "/" || location.pathname === "/dashboard"
                            : location.pathname === item.path;
                        return (
                          <>
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Icon
                                className="w-4 h-4 shrink-0 ab-sidebar-item-icon"
                                strokeWidth={active ? 2 : 1.6}
                              />
                              <span className="truncate">{item.label}</span>
                            </div>
                            {item.badge ? (
                              <span className="px-1.5 py-0.5 text-[10px] font-semibold font-mono tabular rounded-full ab-sidebar-badge shrink-0 leading-none">
                                {item.badge}
                              </span>
                            ) : item.showLiveDot ? (
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  active ? "bg-white" : "bg-[#22C55E]"
                                }`}
                              />
                            ) : null}
                          </>
                        );
                      }}
                    </NavLink>
                  );
                })}
              </div>
            ))}
          </div>
        </nav>

        {/* Footer / Dynamic User & Logout */}
        <div className="p-3.5 border-t ab-sidebar-divider flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-full ab-brand-grad flex items-center justify-center text-white text-xs font-semibold shrink-0">
              {userInitials}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium ab-sidebar-user-name truncate">
                {displayName}
              </div>
              <div className="text-[11px] ab-sidebar-user-role truncate">
                {userRole}
              </div>
            </div>
          </div>

          <button
            onClick={logout}
            title="Sign out"
            className="p-1.5 ab-sidebar-action rounded-lg transition-colors duration-150 focus:outline-none"
          >
            <LogOut className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      </aside>
    </>
  );
};
