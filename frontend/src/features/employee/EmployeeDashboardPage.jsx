import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "../../store/authStore.js";
import { useUIStore } from "../../store/uiStore.js";
import { enquiriesApi } from "../enquiries/enquiries.api.js";
import api from "../../lib/axios.js";
import { formatIndianWhatsAppNumber, prettyIndianPhone } from "../../utils/phoneUtils.js";
import {
  isPendingStatus,
  isInProgressStatus,
  isCompletedStatus,
  matchesStatusBucket,
} from "../../utils/statusLifecycle.js";
import { DutyStatusPill } from "./DutyStatusPill.jsx";
import {
  Phone,
  MessageCircle,
  RefreshCw,
  Loader2,
  RotateCcw,
  Calendar,
  AlertTriangle,
} from "lucide-react";

const waLink = (phone, text) =>
  `https://wa.me/${formatIndianWhatsAppNumber(phone)}?text=${encodeURIComponent(text)}`;

const patchCachedList = (old, key, id, patch) => {
  if (!old) return old;
  const apply = (arr) =>
    Array.isArray(arr) ? arr.map((item) => (item._id === id ? { ...item, ...patch } : item)) : arr;
  if (old?.data?.[key]) {
    return { ...old, data: { ...old.data, [key]: apply(old.data[key]) } };
  }
  if (old?.[key]) {
    return { ...old, [key]: apply(old[key]) };
  }
  return old;
};

const statusBadgeMeta = (s, type = "enquiry") => {
  if (isCompletedStatus(s)) {
    return {
      label: "COMPLETED",
      cls: "ab-status-ok",
    };
  }
  if (isInProgressStatus(s)) {
    return {
      label: "IN PROGRESS",
      cls: "ab-status-info",
    };
  }
  return {
    label: type === "task" && String(s || "").toLowerCase() !== "new" ? "PENDING" : "NEW",
    cls: "ab-status-warn",
  };
};

export const EmployeeDashboardPage = () => {
  const { user, currentWorkspace, workspace } = useAuthStore();
  const { globalSearch } = useUIStore();
  const activeWs = currentWorkspace || workspace;
  const wsId = activeWs?._id || activeWs?.id;
  const department = activeWs?.category || user?.department || "General";
  const isDelivery = department.toLowerCase() === "delivery";
  const doneVerb = isDelivery ? "Delivered" : "Completed";
  const queryClient = useQueryClient();
  const name = user?.name || user?.email?.split("@")[0] || "there";

  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("enquiries");
  const [statusFilter, setStatusFilter] = useState("all"); // 'all' | 'pending' | 'in_progress' | 'completed'
  const [periodFilter, setPeriodFilter] = useState(null); // null | 'today' | 'week' | 'month'
  const [confirmRevert, setConfirmRevert] = useState(null); // { type: 'enquiry'|'task', id, label }
  const [actionMsg, setActionMsg] = useState(null);

  const showActionMsg = (text, isError = false) => {
    setActionMsg({ text, isError });
    clearTimeout(window._empToastTimer);
    window._empToastTimer = setTimeout(() => setActionMsg(null), 2600);
  };

  const { data: enqRes, isLoading: enqLoading } = useQuery({
    queryKey: ["emp-enq", wsId],
    queryFn: () => enquiriesApi.list({ limit: 250 }),
    enabled: !!wsId,
    refetchInterval: 15000,
  });

  const { data: taskRes, isLoading: taskLoading } = useQuery({
    queryKey: ["emp-tasks", wsId],
    queryFn: () => api.get("/tasks"),
    enabled: !!wsId,
    refetchInterval: 15000,
  });

  const enquiries = enqRes?.data?.enquiries || enqRes?.enquiries || [];
  const tasks = taskRes?.data?.tasks || taskRes?.tasks || [];

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ["emp-enq"] });
    queryClient.invalidateQueries({ queryKey: ["emp-tasks"] });
    queryClient.invalidateQueries({ queryKey: ["md-enq"] });
    queryClient.invalidateQueries({ queryKey: ["md-tasks"] });
    queryClient.invalidateQueries({ queryKey: ["sidebar-badges"] });
  };

  const enquiryStatusMutation = useMutation({
    mutationFn: ({ id, status }) => enquiriesApi.updateStatus(id, status),
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: ["emp-enq", wsId] });
      const prevEnq = queryClient.getQueryData(["emp-enq", wsId]);
      const nowIso = new Date().toISOString();
      const done = isCompletedStatus(status);
      queryClient.setQueryData(["emp-enq", wsId], (old) =>
        patchCachedList(old, "enquiries", id, {
          status,
          resolvedAt: done ? nowIso : null,
          updatedAt: nowIso,
        })
      );
      return { prevEnq };
    },
    onSuccess: (_res, vars) => {
      showActionMsg(`Enquiry moved to ${vars.status.replace("_", " ")}`);
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prevEnq) queryClient.setQueryData(["emp-enq", wsId], ctx.prevEnq);
      showActionMsg(err?.response?.data?.message || "Could not update enquiry status", true);
    },
    onSettled: refreshAll,
  });

  const taskStatusMutation = useMutation({
    mutationFn: ({ id, status }) => api.patch(`/tasks/${id}`, { status }),
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: ["emp-tasks", wsId] });
      const prevTasks = queryClient.getQueryData(["emp-tasks", wsId]);
      const nowIso = new Date().toISOString();
      const done = isCompletedStatus(status);
      queryClient.setQueryData(["emp-tasks", wsId], (old) =>
        patchCachedList(old, "tasks", id, {
          status,
          completedAt: done ? nowIso : null,
          updatedAt: nowIso,
        })
      );
      return { prevTasks };
    },
    onSuccess: (_res, vars) => {
      showActionMsg(`Task moved to ${vars.status === "done" ? "completed" : vars.status.replace("_", " ")}`);
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prevTasks) queryClient.setQueryData(["emp-tasks", wsId], ctx.prevTasks);
      showActionMsg(err?.response?.data?.message || "Could not update task status", true);
    },
    onSettled: refreshAll,
  });

  // Per-bucket counts split by Enquiries vs Tasks so totals are unambiguous
  const enqPendingCount = enquiries.filter((e) => isPendingStatus(e.status)).length;
  const enqInProgCount = enquiries.filter((e) => isInProgressStatus(e.status)).length;
  const enqDoneCount = enquiries.filter((e) => isCompletedStatus(e.status)).length;
  const taskPendingCount = tasks.filter((t) => isPendingStatus(t.status)).length;
  const taskInProgCount = tasks.filter((t) => isInProgressStatus(t.status)).length;
  const taskDoneCount = tasks.filter((t) => isCompletedStatus(t.status)).length;

  const summaryCards = [
    {
      id: "pending",
      label: "Pending",
      total: enqPendingCount + taskPendingCount,
      enqCount: enqPendingCount,
      taskCount: taskPendingCount,
      textCls: "text-status-warn",
      activeCls: "bg-[rgba(245,158,11,0.12)] ring-1 ring-inset ring-status-warn",
    },
    {
      id: "in_progress",
      label: "In Progress",
      total: enqInProgCount + taskInProgCount,
      enqCount: enqInProgCount,
      taskCount: taskInProgCount,
      textCls: "text-status-info",
      activeCls: "bg-[rgba(14,165,233,0.12)] ring-1 ring-inset ring-status-info",
    },
    {
      id: "completed",
      label: "Completed",
      total: enqDoneCount + taskDoneCount,
      enqCount: enqDoneCount,
      taskCount: taskDoneCount,
      textCls: "text-status-ok",
      activeCls: "bg-[rgba(16,185,129,0.12)] ring-1 ring-inset ring-status-ok",
    },
  ];

  const completedSummaryCount = enqDoneCount + taskDoneCount;
  const totalSummaryCount = enquiries.length + tasks.length;
  const completionPercentage =
    totalSummaryCount > 0 ? Math.round((completedSummaryCount / totalSummaryCount) * 100) : 0;

  // Today / This Week / This Month completion metrics (real DB timestamps)
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysSinceMonday = (now.getDay() + 6) % 7;
  const startOfWeek = new Date(startOfToday);
  startOfWeek.setDate(startOfWeek.getDate() - daysSinceMonday);
  const startOfCalendarMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  // Keep This Month inclusive of any active week days at a month boundary so This Week never exceeds This Month
  const startOfMonth = new Date(Math.min(startOfCalendarMonth.getTime(), startOfWeek.getTime()));

  const getDoneTime = (item) => {
    const raw = item.resolvedAt || item.closedAt || item.completedAt || item.updatedAt || item.createdAt;
    const d = raw ? new Date(raw) : null;
    return d && !Number.isNaN(d.getTime()) ? d : null;
  };
  const matchesPeriod = (item, period) => {
    if (!period) return true;
    if (!isCompletedStatus(item.status)) return false;
    const d = getDoneTime(item);
    if (!d) return false;
    if (period === "today") return d >= startOfToday;
    if (period === "week") return d >= startOfWeek;
    if (period === "month") return d >= startOfMonth;
    return true;
  };
  const formatDoneDate = (item) => {
    const d = getDoneTime(item);
    if (!d) return "";
    const timeStr = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
    if (d >= startOfToday) return `Today, ${timeStr}`;
    return `${d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, ${timeStr}`;
  };

  const completedItemsAll = [...enquiries, ...tasks].filter((item) =>
    isCompletedStatus(item.status)
  );
  const todayCompleted = completedItemsAll.filter((it) => matchesPeriod(it, "today")).length;
  const weekCompleted = completedItemsAll.filter((it) => matchesPeriod(it, "week")).length;
  const monthCompleted = completedItemsAll.filter((it) => matchesPeriod(it, "month")).length;

  // Per-tab open badge counts (Pending + In Progress)
  const openEnquiriesCount = enquiries.filter((e) => !isCompletedStatus(e.status)).length;
  const openTasksCount = tasks.filter((t) => !isCompletedStatus(t.status)).length;

  const searchQ = globalSearch.trim().toLowerCase();
  const filteredEnquiries = enquiries.filter((e) => {
    const searchOk =
      !searchQ ||
      [e.name, e.phone, e.message, e.category, e.metadata?.productName].some((v) =>
        String(v || "").toLowerCase().includes(searchQ)
      );
    return searchOk && matchesStatusBucket(e.status, statusFilter) && matchesPeriod(e, periodFilter);
  });
  const filteredTasks = tasks.filter((t) => {
    const searchOk =
      !searchQ ||
      [t.title, t.description, t.department].some((v) =>
        String(v || "").toLowerCase().includes(searchQ)
      );
    return searchOk && matchesStatusBucket(t.status, statusFilter) && matchesPeriod(t, periodFilter);
  });

  const activeEnquiries = filteredEnquiries.filter((e) => !isCompletedStatus(e.status));
  const completedEnquiries = filteredEnquiries.filter((e) => isCompletedStatus(e.status));
  const activeTasks = filteredTasks.filter((t) => !isCompletedStatus(t.status));
  const completedTasks = filteredTasks.filter((t) => isCompletedStatus(t.status));

  const switchTabForMatches = (nextStatus, nextPeriod) => {
    const enqMatch = enquiries.some(
      (e) => matchesStatusBucket(e.status, nextStatus) && matchesPeriod(e, nextPeriod)
    );
    const taskMatch = tasks.some(
      (t) => matchesStatusBucket(t.status, nextStatus) && matchesPeriod(t, nextPeriod)
    );
    if (activeTab === "enquiries" && !enqMatch && taskMatch) setActiveTab("tasks");
    else if (activeTab === "tasks" && !taskMatch && enqMatch) setActiveTab("enquiries");
  };

  const toggleSummaryBucket = (bucket) => {
    const next = !periodFilter && statusFilter === bucket ? "all" : bucket;
    setPeriodFilter(null);
    setStatusFilter(next);
    if (next !== "all") switchTabForMatches(next, null);
  };

  const togglePeriodBucket = (period) => {
    const nextPeriod = periodFilter === period ? null : period;
    setPeriodFilter(nextPeriod);
    setStatusFilter(nextPeriod ? "completed" : "all");
    if (nextPeriod) switchTabForMatches("completed", nextPeriod);
  };

  const enqFilteredTabCount =
    statusFilter === "all" && !periodFilter ? openEnquiriesCount : filteredEnquiries.length;
  const taskFilteredTabCount =
    statusFilter === "all" && !periodFilter ? openTasksCount : filteredTasks.length;

  const tabItems = activeTab === "enquiries" ? enquiries : tasks;
  const tabStatusCounts = {
    all: tabItems.length,
    pending: tabItems.filter((x) => isPendingStatus(x.status)).length,
    in_progress: tabItems.filter((x) => isInProgressStatus(x.status)).length,
    completed: tabItems.filter(
      (x) => isCompletedStatus(x.status) && matchesPeriod(x, periodFilter)
    ).length,
  };

  const openWhatsApp = (e) => {
    if (!e?._id) return;
    const params = new URLSearchParams({ enquiryId: String(e._id) });
    if (e.phone) params.set("phone", String(e.phone));
    navigate(`/employee/whatsapp?${params.toString()}`, { state: { enquiry: e } });
  };

  const handleConfirmRevert = () => {
    if (!confirmRevert) return;
    if (confirmRevert.type === "enquiry") {
      enquiryStatusMutation.mutate({ id: confirmRevert.id, status: "in_progress" });
    } else {
      taskStatusMutation.mutate({ id: confirmRevert.id, status: "in_progress" });
    }
    setConfirmRevert(null);
  };

  const renderEnquiryCard = (e) => {
    const badge = statusBadgeMeta(e.status, "enquiry");
    const completed = isCompletedStatus(e.status);
    const pending = isPendingStatus(e.status);
    const busy = enquiryStatusMutation.isPending;

    return (
      <div
        key={e._id}
        className={`ab-card ab-card-hover p-4 space-y-2.5 ${
          completed ? "opacity-80" : ""
        }`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-ink-text truncate">{e.name}</h3>
            {e.phone && (
              <p className="text-xs font-mono tabular text-ink-secondary mt-0.5">
                {prettyIndianPhone(e.phone)}
              </p>
            )}
          </div>
          <span
            className={`shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-medium ${badge.cls}`}
          >
            {badge.label.toLowerCase()}
          </span>
        </div>

        {e.metadata?.productName && (
          <p className="text-xs font-medium text-accent-text truncate">
            Product: {e.metadata.productName}
          </p>
        )}

        {e.message && (
          <p className="text-xs text-ink-secondary line-clamp-2 leading-relaxed">{e.message}</p>
        )}

        {completed && formatDoneDate(e) && (
          <p className="text-[11px] font-medium text-status-ok inline-flex items-center gap-1">
            <Calendar className="w-3 h-3" strokeWidth={1.5} />
            <span>{doneVerb}: {formatDoneDate(e)}</span>
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {!completed ? (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                enquiryStatusMutation.mutate({
                  id: e._id,
                  status: pending ? "in_progress" : "resolved",
                })
              }
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                pending
                  ? "ab-status-info hover:opacity-90"
                  : "ab-status-ok hover:opacity-90"
              }`}
            >
              {pending
                ? isDelivery
                  ? "Out for delivery"
                  : "Start"
                : isDelivery
                  ? "Mark delivered"
                  : "Mark resolved"}
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                setConfirmRevert({
                  type: "enquiry",
                  id: e._id,
                  label: e.name || "this enquiry",
                })
              }
              className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium ab-btn-secondary hover:text-status-warn inline-flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Revert</span>
            </button>
          )}

          {e.phone && (
            <>
              <button
                type="button"
                onClick={() => openWhatsApp(e)}
                className="min-h-[36px] px-3 py-1.5 rounded-lg ab-btn-primary text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>WhatsApp</span>
              </button>
              <a
                href={`tel:${e.phone}`}
                className="min-h-[36px] px-3 py-1.5 rounded-lg ab-btn-secondary text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
              >
                <Phone className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Call</span>
              </a>
            </>
          )}
        </div>
      </div>
    );
  };

  const renderTaskCard = (t) => {
    const badge = statusBadgeMeta(t.status, "task");
    const completed = isCompletedStatus(t.status);
    const pending = isPendingStatus(t.status);
    const busy = taskStatusMutation.isPending;

    return (
      <div
        key={t._id}
        className={`ab-card ab-card-hover p-4 space-y-2.5 ${
          completed ? "opacity-80" : ""
        }`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-semibold text-ink-text leading-snug">{t.title}</h3>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-ink-secondary">
              <span className="px-2 py-0.5 rounded-md bg-elevated text-ink-secondary border border-border font-medium text-[11px]">
                {t.department || department}
              </span>
              {t.dueDate && (
                <span className="inline-flex items-center gap-1 text-ink-muted font-mono tabular text-[11px]">
                  <Calendar className="w-3 h-3" strokeWidth={1.5} />
                  Due {new Date(t.dueDate).toLocaleDateString("en-IN")}
                </span>
              )}
            </div>
          </div>
          <span
            className={`shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-medium ${badge.cls}`}
          >
            {badge.label.toLowerCase()}
          </span>
        </div>

        {t.description && (
          <p className="text-xs text-ink-secondary line-clamp-2 leading-relaxed">{t.description}</p>
        )}

        {completed && formatDoneDate(t) && (
          <p className="text-[11px] font-medium text-status-ok inline-flex items-center gap-1">
            <Calendar className="w-3 h-3" strokeWidth={1.5} />
            <span>{doneVerb}: {formatDoneDate(t)}</span>
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {!completed ? (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                taskStatusMutation.mutate({
                  id: t._id,
                  status: pending ? "in_progress" : "done",
                })
              }
              className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                pending
                  ? "ab-status-info hover:opacity-90"
                  : "ab-status-ok hover:opacity-90"
              }`}
            >
              {pending
                ? isDelivery
                  ? "Out for delivery"
                  : "Start"
                : isDelivery
                  ? "Mark delivered"
                  : "Mark resolved"}
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                setConfirmRevert({
                  type: "task",
                  id: t._id,
                  label: t.title || "this task",
                })
              }
              className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium ab-btn-secondary hover:text-status-warn inline-flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Revert</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderSection = (activeItems, completedItems, renderer, loading, emptyLabel) => {
    if (loading) {
      return (
        <div className="py-12 flex justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-accent-text" />
        </div>
      );
    }

    if (activeItems.length === 0 && completedItems.length === 0) {
      return (
        <div className="ab-card p-8 text-center text-xs text-ink-secondary space-y-2">
          <p>{statusFilter !== "all" ? `No ${statusFilter.replace("_", " ")} items in this tab.` : emptyLabel}</p>
          {statusFilter !== "all" && (
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className="text-accent-text font-semibold hover:underline"
            >
              Show all statuses
            </button>
          )}
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {activeItems.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {activeItems.map(renderer)}
          </div>
        )}

        {completedItems.length > 0 && (
          <div className="pt-1 space-y-2.5">
            {statusFilter === "all" && (
              <div className="flex items-center gap-2 px-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-status-ok">
                  Completed ({completedItems.length})
                </span>
                <div className="h-px flex-1 bg-border" />
              </div>
            )}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {completedItems.map(renderer)}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="page-fade space-y-4 sm:space-y-5 max-w-5xl mx-auto">
      {actionMsg && (
        <div
          className={`fixed bottom-20 md:bottom-6 right-4 z-50 px-4 py-2.5 rounded-xl text-xs font-bold shadow-xl ${
            actionMsg.isError
              ? "ab-status-danger bg-surface"
              : "ab-status-ok bg-surface"
          }`}
        >
          {actionMsg.text}
        </div>
      )}

      {/* Greeting + Desktop Duty Status Pill */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-semibold text-ink-text tracking-tight">
            {name} · {department} queue
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Enquiries and tasks assigned to your desk
          </p>
        </div>

        <div className="hidden md:flex items-center gap-2">
          <DutyStatusPill />
          <button
            type="button"
            onClick={refreshAll}
            title="Refresh dashboard"
            className="p-2 rounded-lg ab-btn-secondary text-ink-secondary hover:text-ink-text transition-colors"
          >
            <RefreshCw className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {/* 3-Column Live Work Summary (Clickable Status Filters) + Daily Progress Bar */}
      <div className="ab-card overflow-hidden">
        <div className="grid grid-cols-3 divide-x divide-border text-center">
          {summaryCards.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => toggleSummaryBucket(card.id)}
              className={`py-3.5 px-2 sm:py-4 transition-colors focus:outline-none ${
                statusFilter === card.id ? "bg-elevated" : "hover:bg-elevated/60"
              }`}
            >
              <p className={`text-xs font-medium ${card.textCls}`}>{card.label}</p>
              <p className={`text-2xl sm:text-3xl font-semibold font-mono tabular mt-1 leading-none ${card.textCls}`}>
                {card.total}
              </p>
              <p className="text-[11px] font-mono tabular text-ink-muted mt-1.5 whitespace-nowrap">
                {card.enqCount} enq · {card.taskCount} task
              </p>
            </button>
          ))}
        </div>

        <div className="px-4 py-3 border-t border-border space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-ink-secondary font-mono tabular">
              {completionPercentage}% completed
            </span>
            <span className="text-[11px] font-mono tabular text-ink-muted">
              {completedSummaryCount} / {totalSummaryCount}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-elevated overflow-hidden">
            <div
              className="h-full rounded-full ab-brand-grad transition-all duration-300"
              style={{ width: `${completionPercentage}%` }}
            />
          </div>
        </div>

        {/* Clickable Today / This Week / This Month Completion Breakdown */}
        <div className="grid grid-cols-3 divide-x divide-border border-t border-border text-center bg-elevated/50">
          {[
            { id: "today", label: "Today", count: todayCompleted },
            { id: "week", label: "This week", count: weekCompleted },
            { id: "month", label: "This month", count: monthCompleted },
          ].map((period) => (
            <button
              key={period.id}
              type="button"
              onClick={() => togglePeriodBucket(period.id)}
              className={`py-2.5 px-2 sm:py-3 transition-colors focus:outline-none ${
                periodFilter === period.id
                  ? "bg-accentSoft"
                  : "hover:bg-elevated"
              }`}
            >
              <p className="text-[11px] font-medium text-ink-muted">{period.label}</p>
              <p className={`text-xs font-medium font-mono tabular mt-0.5 whitespace-nowrap ${periodFilter === period.id ? "text-accent-text" : "text-ink-text"}`}>
                {period.count} {doneVerb.toLowerCase()}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* 2-Tab Work Switcher */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => setActiveTab("enquiries")}
          className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-medium border transition-colors truncate ${
            activeTab === "enquiries"
              ? "ab-btn-primary border-accent font-semibold"
              : "bg-surface border-border text-ink-secondary hover:text-ink-text"
          }`}
        >
          Customer enquiries ({enqFilteredTabCount})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("tasks")}
          className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-medium border transition-colors truncate ${
            activeTab === "tasks"
              ? "ab-btn-primary border-accent font-semibold"
              : "bg-surface border-border text-ink-secondary hover:text-ink-text"
          }`}
        >
          Owner tasks ({taskFilteredTabCount})
        </button>
      </div>

      {/* Status Filter Pills + Active Period Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "all", label: `All (${tabStatusCounts.all})` },
            { id: "pending", label: `Pending (${tabStatusCounts.pending})` },
            { id: "in_progress", label: `In progress (${tabStatusCounts.in_progress})` },
            { id: "completed", label: `Completed (${tabStatusCounts.completed})` },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setPeriodFilter(null);
                setStatusFilter(f.id);
              }}
              className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium font-mono tabular border transition-colors ${
                statusFilter === f.id
                  ? "bg-accentSoft text-accent-text border-accentBorder font-semibold"
                  : "bg-surface text-ink-secondary border-border hover:text-ink-text"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {periodFilter && (
          <button
            type="button"
            onClick={() => {
              setPeriodFilter(null);
              setStatusFilter("all");
            }}
            className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-accentSoft border border-accentBorder text-accent-text hover:bg-accentBorder"
          >
            {periodFilter === "today" ? "Today" : periodFilter === "week" ? "This Week" : "This Month"} ×
          </button>
        )}
      </div>

      {/* Work Cards List (Strictly separated by active tab) */}
      {activeTab === "enquiries"
        ? renderSection(
            activeEnquiries,
            completedEnquiries,
            renderEnquiryCard,
            enqLoading,
            periodFilter
              ? `No completed customer enquiries for ${periodFilter === "today" ? "today" : `this ${periodFilter}`}.`
              : "No customer enquiries in your department queue yet."
          )
        : renderSection(
            activeTasks,
            completedTasks,
            renderTaskCard,
            taskLoading,
            periodFilter
              ? `No completed owner tasks for ${periodFilter === "today" ? "today" : `this ${periodFilter}`}.`
              : "No owner tasks assigned to your department yet."
          )}

      {/* Confirmation Popup for Reverting Completed Items */}
      {confirmRevert && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
          onClick={() => setConfirmRevert(null)}
        >
          <div
            className="w-full max-w-sm ab-card p-5 space-y-4 shadow-2xl"
            onClick={(ev) => ev.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg ab-status-warn flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" strokeWidth={1.5} />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-ink-text">Revert completed item?</h4>
                <p className="text-xs text-ink-secondary mt-1">
                  Move <span className="text-ink-text font-medium">"{confirmRevert.label}"</span> back to{" "}
                  <span className="text-status-info font-medium">In progress</span>?
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmRevert(null)}
                className="py-2 px-3 rounded-lg ab-btn-secondary text-xs font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRevert}
                className="py-2 px-3 rounded-lg ab-btn-primary text-xs font-semibold transition-colors"
              >
                Yes, revert
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default EmployeeDashboardPage;
