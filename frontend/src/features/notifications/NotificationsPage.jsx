import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import api from "../../lib/axios.js";
import {
  Bell,
  AlertCircle,
  MessageSquare,
  GitFork,
  UserPlus,
  Check,
} from "lucide-react";

export const NotificationsPage = () => {
  const [activeTab, setActiveTab] = useState("all");

  const { data, refetch } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api.get("/notifications"),
  });

  const dbNotifications = data?.data?.notifications || [];

  const notifications = dbNotifications.map((n, idx) => {
    const titleLower = (n.title || "").toLowerCase();
    const isWorkflow = n.type === "workflow" || titleLower.includes("workflow");
    const isTask = n.type === "task" || titleLower.includes("task");
    const isEnquiry = n.type === "enquiry" || titleLower.includes("enquiry");
    const isTeam = n.type === "team" || titleLower.includes("member") || titleLower.includes("invite");

    let Icon = Bell;
    let color = "ab-status-info";
    if (isWorkflow) {
      Icon = GitFork;
      color = "bg-accentSoft text-accent-text border-accentBorder";
    } else if (isTask) {
      Icon = AlertCircle;
      color = "ab-status-danger";
    } else if (isEnquiry) {
      Icon = MessageSquare;
      color = "ab-status-info";
    } else if (isTeam) {
      Icon = UserPlus;
      color = "ab-status-warn";
    }

    return {
      id: n._id || n.id || `notif_${idx}`,
      title: n.title || "Workspace Update",
      subtitle: n.message || n.subtitle || "Activity registered in workspace.",
      time: n.createdAt
        ? new Date(n.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        : "Just now",
      type: n.type || "system",
      unread: n.read === false,
      color,
      icon: Icon,
    };
  });

  const handleMarkAllRead = async () => {
    try {
      await api.patch("/notifications/read-all");
      refetch();
    } catch {
      // noop
    }
  };

  const filtered = notifications.filter((n) => {
    if (activeTab === "all") return true;
    if (activeTab === "system") return n.type === "system";
    if (activeTab === "task") return n.type === "task";
    if (activeTab === "workflow") return n.type === "workflow";
    if (activeTab === "team") return n.type === "team";
    return true;
  });

  const categories = [
    { id: "all", label: `All (${notifications.length})` },
    { id: "system", label: "System" },
    { id: "task", label: "Task Updates" },
    { id: "workflow", label: "Workflow" },
    { id: "team", label: "Team" },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-ink-text tracking-tight">
            Notifications
          </h1>
          <p className="text-xs text-ink-secondary mt-1 font-medium">
            Stay updated with your workflows, enquiries, and team activity.
          </p>
        </div>

        <button
          onClick={handleMarkAllRead}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ab-btn-secondary text-xs font-semibold transition-colors shadow-2xs self-start sm:self-auto"
        >
          <Check className="w-3.5 h-3.5 text-accent-text" />
          <span>Mark all as read</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-border">
        {categories.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setActiveTab(cat.id)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
              activeTab === cat.id
                ? "bg-accentSoft text-accent-text border border-accentBorder"
                : "text-ink-secondary hover:text-ink-text hover:bg-elevated"
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Notifications List or Empty State */}
      {filtered.length === 0 ? (
        <div className="ab-card p-12 text-center">
          <div className="w-14 h-14 rounded-2xl bg-accentSoft border border-accentBorder text-accent-text flex items-center justify-center mx-auto mb-3">
            <Bell className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-ink-text">No notifications</h3>
          <p className="text-xs text-ink-secondary mt-1 max-w-sm mx-auto">
            You're completely caught up! New alerts on enquiry assignments, workflow triggers, and team updates will show up here.
          </p>
        </div>
      ) : (
        <div className="ab-card divide-y divide-border overflow-hidden">
          {filtered.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                className={`p-4 sm:px-6 flex items-center justify-between gap-4 hover:bg-elevated/60 transition-colors cursor-pointer ${
                  item.unread ? "bg-accentSoft" : ""
                }`}
              >
                {/* Icon & Details */}
                <div className="flex items-center gap-4 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 ${item.color}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-ink-text truncate">
                        {item.title}
                      </span>
                      {item.unread && (
                        <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" />
                      )}
                    </div>
                    <div className="text-xs text-ink-secondary mt-0.5 truncate">
                      {item.subtitle}
                    </div>
                  </div>
                </div>

                {/* Timestamp */}
                <span className="text-[11px] font-semibold text-ink-muted shrink-0">
                  {item.time}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
