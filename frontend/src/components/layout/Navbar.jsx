import React, { useState, useEffect, useRef } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "../../store/authStore.js";
import { useUIStore } from "../../store/uiStore.js";
import { dashboardApi } from "../../features/dashboard/dashboard.api.js";
import {
  Search,
  Bell,
  Command,
  Menu,
  X,
  Check,
  CheckCheck,
  GitFork,
  MessageSquare,
  CheckSquare,
  Settings,
  LogOut,
  Users,
  Loader2,
  ExternalLink,
  Info,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Sun,
  Moon,
  Zap,
} from "lucide-react";

export const Navbar = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, currentWorkspace, workspace, logout } = useAuthStore();
  const { toggleSidebar, theme, toggleTheme, globalSearch, setGlobalSearch } = useUIStore();
  const activeWs = currentWorkspace || workspace;
  const activeWsId = activeWs?._id || activeWs?.id;
  const location = useLocation();

  // Inline page search (filters the current page; no modal popup)

  // Dropdown States
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const notificationsRef = useRef(null);
  const profileRef = useRef(null);

  const displayName =
    user?.name || (user?.email ? user.email.split("@")[0] : "Admin");
  const userInitials = (displayName?.[0] || "A").toUpperCase();
  const rawRole = (user?.role || activeWs?.role || "owner").toLowerCase();
  const isEmployee = ["sales", "support", "delivery", "member", "employee"].includes(rawRole);
  const userRole = isEmployee
    ? "Employee"
    : rawRole.charAt(0).toUpperCase() + rawRole.slice(1);

  // 1. Live AI Agent & Workflow Status
  const { data: statusRes } = useQuery({
    queryKey: ["dashboard-status", activeWsId],
    queryFn: () => dashboardApi.getStatus(),
    enabled: !!activeWsId,
    refetchInterval: 20000,
  });

  const statusData = statusRes?.data || statusRes || {};
  const agentStatus = statusData.status || "active";
  const agentText = statusData.text || "AutoBiz Active";
  const activeWorkflowsCount = statusData.activeWorkflows ?? 0;

  // 2. Real Notifications
  const { data: notifRes } = useQuery({
    queryKey: ["notifications", user?._id],
    queryFn: () => dashboardApi.getNotifications(),
    enabled: !!user?._id,
    refetchInterval: 15000,
  });

  const notificationsList = notifRes?.data?.notifications || notifRes?.notifications || [];
  const unreadCount = notificationsList.filter((n) => !n.isRead).length;

  // Mark single notification read
  const markReadMutation = useMutation({
    mutationFn: (id) => dashboardApi.markNotificationRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications", user?._id] });
    },
  });

  // Mark all notifications read
  const markAllReadMutation = useMutation({
    mutationFn: () => dashboardApi.markAllNotificationsRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications", user?._id] });
    },
  });

  // Clear inline search whenever the page changes
  useEffect(() => {
    setGlobalSearch("");
  }, [location.pathname]);

  // Escape clears the inline search and closes popovers
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setGlobalSearch("");
        setIsNotificationsOpen(false);
        setIsProfileOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Click outside listener for dropdowns
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notificationsRef.current && !notificationsRef.current.contains(e.target)) {
        setIsNotificationsOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setIsProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <>
      <header className="h-16 bg-side border-b border-border px-4 sm:px-6 flex items-center justify-between sticky top-0 z-20 font-sans">
        {/* Left: Mobile Menu Toggle + Inline Page Search */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggleSidebar}
            className="md:hidden p-2 text-ink-secondary hover:text-ink-text rounded-lg hover:bg-elevated transition-colors duration-150 focus:outline-none"
            aria-label="Toggle navigation menu"
          >
            <Menu className="w-5 h-5" strokeWidth={1.5} />
          </button>

          {/* Inline page search — filters the current page directly */}
          <div className="relative flex-1 min-w-0 sm:flex-none sm:w-80">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" strokeWidth={1.5} />
            <input
              type="text"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Search current view..."
              className="w-full bg-surface border border-border text-xs rounded-full pl-9 pr-8 py-2 text-ink-text placeholder-ink-muted hover:border-border2 focus:outline-none focus:border-accent transition-colors duration-150 truncate"
            />
            {globalSearch && (
              <button onClick={() => setGlobalSearch("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-text" aria-label="Clear search">
                <X className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            )}
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          {/* AI Agent Status Pill connected to backend */}
          <div
            title={`Active Pipelines: ${activeWorkflowsCount}`}
            className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-accentSoft border border-accentBorder text-xs font-medium text-accent-text select-none cursor-default"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                agentStatus === "active"
                  ? "bg-status-ok"
                  : agentStatus === "idle"
                  ? "bg-status-warn"
                  : "bg-status-danger"
              }`}
            />
            <span>{agentText}</span>
          </div>

          {/* Theme toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            aria-label="Toggle theme"
            className="p-2 text-ink-secondary hover:text-ink-text rounded-lg hover:bg-elevated transition-colors duration-150 focus:outline-none"
          >
            {theme === "dark" ? <Sun className="w-4 h-4" strokeWidth={1.5} /> : <Moon className="w-4 h-4" strokeWidth={1.5} />}
          </button>

          {/* Notifications Dropdown Toggle */}
          <div className="relative" ref={notificationsRef}>
            <button
              type="button"
              onClick={() => setIsNotificationsOpen(!isNotificationsOpen)}
              className="relative p-2 text-ink-secondary hover:text-ink-text rounded-lg hover:bg-elevated transition-colors duration-150 focus:outline-none"
              aria-label="View notifications"
            >
              <Bell className="w-4 h-4" strokeWidth={1.5} />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-accent ring-2 ring-side" />
              )}
            </button>

            {/* Notifications Dropdown Panel */}
            {isNotificationsOpen && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-surface border border-border rounded-2xl shadow-card z-50 overflow-hidden font-sans page-fade">
                <div className="px-4 py-3 border-b border-border flex items-center justify-between bg-side">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-ink-text">Notifications</span>
                    {unreadCount > 0 && (
                      <span className="px-2 py-0.5 text-[11px] font-medium font-mono tabular rounded-full bg-accentSoft text-accent-text border border-accentBorder">
                        {unreadCount} unread
                      </span>
                    )}
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => markAllReadMutation.mutate()}
                      className="text-xs font-medium text-accent-text hover:text-accent transition-colors flex items-center gap-1"
                    >
                      <CheckCheck className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>Mark all read</span>
                    </button>
                  )}
                </div>

                <div className="max-h-80 overflow-y-auto divide-y divide-border">
                  {notificationsList.length === 0 ? (
                    <div className="py-8 px-4 text-center">
                      <div className="w-9 h-9 rounded-full bg-elevated text-status-ok flex items-center justify-center mx-auto mb-2 border border-border">
                        <Check className="w-4 h-4" strokeWidth={1.5} />
                      </div>
                      <p className="text-xs font-medium text-ink-text">All caught up</p>
                      <p className="text-xs text-ink-muted mt-0.5">
                        No pending alerts for this workspace.
                      </p>
                    </div>
                  ) : (
                    notificationsList.map((item) => (
                      <div
                        key={item._id}
                        onClick={() => {
                          if (!item.isRead) markReadMutation.mutate(item._id);
                          if (item.link) {
                            setIsNotificationsOpen(false);
                            navigate(item.link);
                          }
                        }}
                        className={`p-3.5 flex items-start gap-3 hover:bg-elevated/70 cursor-pointer transition-colors duration-150 ${
                          !item.isRead ? "bg-accentSoft" : ""
                        }`}
                      >
                        <div className="p-1.5 rounded-lg bg-elevated border border-border text-ink-secondary shrink-0 mt-0.5">
                          {item.type === "error" ? (
                            <AlertCircle className="w-4 h-4 text-status-danger" strokeWidth={1.5} />
                          ) : item.type === "warning" ? (
                            <AlertTriangle className="w-4 h-4 text-status-warn" strokeWidth={1.5} />
                          ) : item.type === "workflow" ? (
                            <GitFork className="w-4 h-4 text-accent-text" strokeWidth={1.5} />
                          ) : (
                            <Info className="w-4 h-4 text-ink-secondary" strokeWidth={1.5} />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-xs truncate ${
                                !item.isRead ? "font-semibold text-ink-text" : "font-medium text-ink-secondary"
                              }`}
                            >
                              {item.title}
                            </span>
                            {!item.isRead && (
                              <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" />
                            )}
                          </div>
                          <p className="text-xs text-ink-secondary line-clamp-2 mt-0.5">
                            {item.message}
                          </p>
                          <span className="text-[11px] font-mono tabular text-ink-muted mt-1 block">
                            {item.createdAt
                              ? new Date(item.createdAt).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })
                              : "Recent"}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="p-2.5 border-t border-border bg-side text-center">
                  <Link
                    to="/notifications"
                    onClick={() => setIsNotificationsOpen(false)}
                    className="text-xs font-medium text-accent-text hover:text-accent transition-colors inline-flex items-center gap-1"
                  >
                    <span>View all notifications</span>
                    <ArrowRight className="w-3 h-3" strokeWidth={1.5} />
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Dynamic User Profile Pill & Dropdown */}
          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => setIsProfileOpen(!isProfileOpen)}
              className="flex items-center gap-2.5 pl-3 border-l border-border focus:outline-none group"
            >
              <div className="w-8 h-8 rounded-full ab-brand-grad flex items-center justify-center text-white font-semibold text-xs shadow-sm transition-transform duration-150 group-hover:scale-105">
                {userInitials}
              </div>
              <div className="hidden sm:block text-left">
                <div className="text-xs font-medium text-ink-text group-hover:text-accent-text transition-colors leading-tight">
                  {displayName}
                </div>
                <div className="text-[11px] text-ink-muted">
                  {userRole}
                </div>
              </div>
            </button>

            {/* Profile Dropdown Panel */}
            {isProfileOpen && (
              <div className="absolute right-0 mt-2 w-56 bg-surface border border-border rounded-2xl shadow-card p-1.5 z-50 page-fade">
                <div className="px-3 py-2 border-b border-border mb-1">
                  <p className="text-xs font-medium text-ink-text truncate">{displayName}</p>
                  <p className="text-[11px] text-ink-muted truncate">{user?.email}</p>
                  <span className="inline-block mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium ab-status-ok">
                    {userRole} · Active
                  </span>
                </div>

                <div className="space-y-0.5">
                  <Link
                    to="/settings"
                    onClick={() => setIsProfileOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-ink-secondary hover:text-ink-text hover:bg-elevated transition-colors"
                  >
                    <Settings className="w-4 h-4 text-ink-muted" strokeWidth={1.5} />
                    <span>Workspace settings</span>
                  </Link>
                  <Link
                    to="/team"
                    onClick={() => setIsProfileOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-ink-secondary hover:text-ink-text hover:bg-elevated transition-colors"
                  >
                    <Users className="w-4 h-4 text-ink-muted" strokeWidth={1.5} />
                    <span>Team members</span>
                  </Link>
                </div>

                <div className="border-t border-border mt-1 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileOpen(false);
                      logout();
                      navigate("/login");
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-status-danger hover:bg-[rgba(225,29,72,0.12)] transition-colors"
                  >
                    <LogOut className="w-4 h-4" strokeWidth={1.5} />
                    <span>Sign out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Global Command Palette / Search Modal Dialog */}
    </>
  );
};
