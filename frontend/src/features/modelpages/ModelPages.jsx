import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  MessageSquare, Package, Link2, Phone, Copy, Download, Plus, Check, X,
  Loader2, QrCode, RotateCw, Sparkles, Send, Upload, Trash2, AlertTriangle,
  TrendingUp, Flame, Users, Trophy, MessageCircle
} from "lucide-react";
import QRCode from "qrcode";
import api from "../../lib/axios.js";
import { useAuthStore } from "../../store/authStore.js";
import { useUIStore } from "../../store/uiStore.js";
import { BrandLogo } from "../../components/common/BrandLogo.jsx";
import { dashboardApi } from "../dashboard/dashboard.api.js";
import { enquiriesApi } from "../enquiries/enquiries.api.js";
import { productsApi } from "../products/products.api.js";
import { toProductThumbUrl } from "../../utils/cloudinaryUrl.js";
import {
  normalizeStatus,
  matchesStatusBucket,
  isPendingStatus,
  isInProgressStatus,
  PENDING_STATUSES,
  IN_PROGRESS_STATUSES,
  COMPLETED_STATUSES,
} from "../../utils/statusLifecycle.js";

// ---------- Demo data (dashboard fallback only when API has no records) ----------
const DEMO_ENQUIRIES = [
  { _id: "demo-e1", name: "Amit Verma", phone: "+91 98260 44120", email: "amit@example.com", status: "new", category: "Sales", message: "Hi, I am interested in the Voltas 1.5 Ton AC. Please share the best price with installation.", metadata: { productName: "Voltas 1.5 Ton 5-Star Inverter AC", productPrice: 38499 }, createdAt: new Date(Date.now() - 1000 * 60 * 4), assignedTo: { name: "Rohan Sharma" } },
  { _id: "demo-e2", name: "Priya Patidar", phone: "+91 99870 11223", email: "priya@example.com", status: "new", category: "Sales", message: "EMI option available hai kya Bajaj card par for Samsung fridge?", metadata: { productName: "Samsung 253L Frost-Free Double Door", productPrice: 26990 }, createdAt: new Date(Date.now() - 1000 * 60 * 22), assignedTo: { name: "Rohan Sharma" } },
  { _id: "demo-e3", name: "Rajesh Chouhan", phone: "+91 90090 55667", email: "rajesh@example.com", status: "in_progress", category: "Support", message: "Kal subah 11 baje technician bhej dijiye Vijay Nagar. AC gas refill needed.", metadata: { productName: "AC Gas Refill & Servicing", productPrice: 599 }, createdAt: new Date(Date.now() - 1000 * 60 * 60 * 3), assignedTo: { name: "Vijay Verma" } },
  { _id: "demo-e4", name: "Sunita Jain", phone: "+91 94250 77889", email: "sunita@example.com", status: "resolved", category: "Delivery", message: "Sony 55 inch TV delivery kab hoga? Order confirm ho gaya tha.", metadata: { productName: "Sony 55\" Bravia TV", productPrice: 57990 }, createdAt: new Date(Date.now() - 1000 * 60 * 60 * 26), assignedTo: { name: "Vijay Verma" } },
  { _id: "demo-e5", name: "Karan Mehta", phone: "+91 88770 33445", email: "karan@example.com", status: "new", category: "Sales", message: "Bulk order for 10 air conditioners in my office. Need a quote.", metadata: { productName: "Godrej 1.5 Ton Inverter AC", productPrice: 31990 }, createdAt: new Date(Date.now() - 1000 * 60 * 60 * 30), assignedTo: null },
];

const DEMO_KPIS = { totalEnquiries: 48, automated: 44, pending: 5, executions: 12 };

// ---------- shared bits from the model ----------
const Glass = ({ className = "", hover = false, children }) => (
  <div className={`ab-card ${hover ? "ab-card-hover" : ""} ${className}`}>{children}</div>
);

const PageHead = ({ title, subtitle, actions }) => (
  <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
    <div>
      <h1 className="text-xl sm:text-2xl font-semibold text-ink-text tracking-tight">{title}</h1>
      {subtitle && <p className="text-sm text-ink-secondary mt-1">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

const Toast = ({ msg }) => {
  if (!msg) return null;
  const isError = /fail|error|failed|invalid|revoked|forbidden|could not|unable/i.test(msg);
  return (
    <div className={`fixed bottom-16 right-5 z-50 max-w-sm px-4 py-2.5 rounded-lg font-medium text-xs shadow-xl page-fade bg-surface ${isError ? "ab-status-danger" : "ab-status-ok"
      }`}>
      {msg}
    </div>
  );
};

const useToast = () => {
  const [msg, setMsg] = useState("");
  const show = (text) => {
    setMsg(text);
    clearTimeout(window._abToast);
    window._abToast = setTimeout(() => setMsg(""), 2600);
  };
  return [msg, show];
};

const copyToClipboard = async (text) => {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      /* fallback below */
    }
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand("copy");
  document.body.removeChild(textarea);
  return ok;
};

const AskAutoBizWidget = () => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "Hi! Ask me anything about today's enquiries, pending tasks, or team performance.",
      source: "ready",
    },
  ]);

  const chatMutation = useMutation({
    mutationFn: (promptText) => api.post("/ai/chat", { prompt: promptText }),
    onSuccess: (res) => {
      const payload = res?.data || res || {};
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: payload.content || "No response returned.",
          source: payload.source || "mock",
        },
      ]);
    },
  });

  const sendPrompt = (textToSend) => {
    const clean = String(textToSend || input).trim();
    if (!clean || chatMutation.isPending) return;
    setMessages((prev) => [...prev, { role: "user", text: clean }]);
    setInput("");
    chatMutation.mutate(clean);
  };

  return createPortal(
    <div className="fixed bottom-16 right-6 z-50">
      {open ? (
        <div className="w-80 sm:w-96 rounded-2xl bg-surface border border-accentBorder shadow-card overflow-hidden flex flex-col max-h-[calc(100vh-9.5rem)] page-fade">
          <div className="px-4 py-3 bg-side border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-accent-text" strokeWidth={1.5} />
              <span className="text-sm font-semibold text-ink-text">Ask AutoBiz</span>
              <span className="px-1.5 py-0.5 rounded-full bg-accentSoft border border-accentBorder text-[10px] font-mono font-medium text-accent-text">
                AI
              </span>
            </div>
            <button type="button" onClick={() => setOpen(false)} className="text-ink-secondary hover:text-ink-text" aria-label="Close Ask AutoBiz">
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>

          <div className="p-3 space-y-2.5 overflow-y-auto flex-1 min-h-[220px] max-h-80 text-xs">
            {messages.map((m, idx) => (
              <div key={idx} className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}>
                <div
                  className={`max-w-[88%] px-3 py-2 rounded-lg leading-relaxed ${m.role === "user"
                      ? "ab-brand-grad text-white font-medium"
                      : "bg-elevated border border-border text-ink-text"
                    }`}
                >
                  {m.text}
                </div>
                {m.role === "assistant" && m.source && m.source !== "ready" && (
                  <span className="text-[10px] text-ink-muted mt-0.5 px-1">
                    {m.source === "gemini" ? "Gemini" : "AutoBiz rule"}
                  </span>
                )}
              </div>
            ))}
            {chatMutation.isPending && (
              <div className="flex items-center gap-1.5 text-accent-text px-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Checking workspace data…</span>
              </div>
            )}
            {chatMutation.isError && (
              <div className="px-3 py-2 rounded-lg ab-status-danger text-xs">
                {chatMutation.error?.response?.data?.message || "Could not reach AutoBiz assistant right now."}
              </div>
            )}
          </div>

          <div className="px-3 pb-2 flex flex-wrap gap-1.5">
            {["Aaj kitni enquiry aayi?", "Pending tasks?", "Top employee?"].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => sendPrompt(q)}
                className="px-2.5 py-1 rounded-full bg-elevated hover:bg-border border border-border text-[11px] font-medium text-ink-secondary hover:text-ink-text transition-colors"
              >
                {q}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendPrompt();
            }}
            className="p-2.5 border-t border-border flex items-center gap-2 bg-side"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about enquiries, tasks, team..."
              className="flex-1 bg-surface border border-border rounded-lg px-3 py-2 text-xs text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent"
            />
            <button
              type="submit"
              disabled={chatMutation.isPending || !input.trim()}
              className="p-2 rounded-lg ab-btn-primary disabled:opacity-40"
              aria-label="Send question"
            >
              <Send className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="px-4 py-2.5 rounded-full ab-brand-grad text-white text-xs font-semibold shadow-[0_10px_24px_-6px_var(--acc)] flex items-center gap-2 transition-transform duration-150 hover:scale-[1.02]"
        >
          <Sparkles className="w-4 h-4 text-white" strokeWidth={1.75} />
          <span>Ask AutoBiz</span>
          <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-mono font-semibold">
            AI
          </span>
        </button>
      )}
    </div>,
    document.body
  );
};

const val = (obj, ...keys) => {
  for (const k of keys) {
    const v = obj?.[k];
    if (v !== undefined && v !== null) {
      // analytics endpoints sometimes return { value, trend, ... } wrappers
      if (typeof v === "object" && "value" in v) return v.value;
      return v;
    }
  }
  return 0;
};

// ---------- 1. Dashboard ----------
const BRIEFING_ICONS = {
  "trending-up": TrendingUp,
  flame: Flame,
  alert: AlertTriangle,
  "message-circle": MessageCircle,
  users: Users,
  trophy: Trophy,
};

export const ModelDashboardPage = () => {
  const { user, currentWorkspace, workspace } = useAuthStore();
  const navigate = useNavigate();
  const activeWs = currentWorkspace || workspace;
  const wsName = activeWs?.name || (user?.name ? `${user.name}'s Workspace` : "Workspace");
  const { data: ov } = useQuery({ queryKey: ["md-ov"], queryFn: () => dashboardApi.getOverview("Last 30 days"), refetchInterval: 15000 });
  const { data: tr } = useQuery({ queryKey: ["md-tr"], queryFn: () => dashboardApi.getEnquiriesTrend("Last 30 days"), refetchInterval: 15000 });
  const { data: bd } = useQuery({ queryKey: ["md-bd"], queryFn: () => dashboardApi.getEnquiryBreakdown("Last 30 days"), refetchInterval: 15000 });
  const { data: ex } = useQuery({ queryKey: ["md-ex"], queryFn: () => dashboardApi.getRecentExecutions(5), refetchInterval: 15000 });
  const {
    data: brRes,
    isFetching: brFetching,
    refetch: refetchBriefing,
  } = useQuery({
    queryKey: ["md-briefing"],
    queryFn: () => dashboardApi.getBriefing(),
    staleTime: 5 * 60 * 1000,
    refetchInterval: 10 * 60 * 1000,
    retry: 1,
  });
  const briefing = brRes?.data || null;
  const briefingText = briefing?.briefing || "";
  const briefingHighlights = Array.isArray(briefing?.highlights) ? briefing.highlights : [];

  const cards = ov?.data?.cards || ov?.cards || {};
  const trend = tr?.data?.trend || tr?.trend || [];
  const breakdown = bd?.data || bd || {};
  const executions = ex?.data?.executions || ex?.executions || [];
  const categories = breakdown.categories || [];
  const total = val(breakdown, "totalEnquiries") || val(cards, "totalEnquiries", "all") || DEMO_KPIS.totalEnquiries;
  const automatedCount = val(cards, "automated", "automations") || DEMO_KPIS.automated;
  const pendingCount = val(cards, "pending", "new") || DEMO_KPIS.pending;
  const recentExecCount = executions.length || DEMO_KPIS.executions;

  const secondaryKpis = [
    { label: "AI auto-assigned", value: automatedCount, sub: "Routed by intent", color: "text-accent" },
    { label: "Pending follow-ups", value: pendingCount, sub: "Awaiting staff reply", color: "text-accent" },
    { label: "Recent automations", value: recentExecCount, sub: "Completed runs", color: "text-ink-text" },
  ];

  const trendSlice = trend.slice(-10);
  const maxTrendVal = Math.max(1, ...trendSlice.map((d) => Number(val(d, "count", "total", "value") || 0)));

  const deptRows = [
    { name: "Sales", colorVar: "var(--acc)", textStyle: { color: "var(--acc-t)" } },
    { name: "Delivery", colorVar: "var(--c2)", textStyle: { color: "var(--c2)" } },
    { name: "Support", colorVar: "var(--c3)", textStyle: { color: "var(--c3)" } },
  ].map((dept) => {
    const item = categories.find((x) => String(x.name || x.category || "").toLowerCase().includes(dept.name.toLowerCase()));
    const count = item ? Number(val(item, "count", "value", "percentage") || 0) : 0;
    return { ...dept, count };
  });
  const deptSum = Math.max(1, deptRows.reduce((acc, d) => acc + d.count, 0));

  return (
    <div className="page-fade space-y-6">
      <PageHead
        title={`${wsName} overview`}
        subtitle="Customer enquiries, department routing, and automated tasks across your catalog."
        actions={
          <span className="px-3 py-1.5 rounded-lg bg-surface border border-border text-xs font-medium text-ink-secondary">
            Last 30 days
          </span>
        }
      />

      {/* AI Daily Briefing */}
      <Glass className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-accentSoft border border-accentBorder text-accent-text flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-ink-text">AI daily briefing</h3>
              <p className="text-[11px] text-ink-muted">
                {briefing?.generatedAt
                  ? `Generated ${new Date(briefing.generatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}${briefing?.cached ? " · cached" : ""}`
                  : "Auto-generated from today's activity"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => refetchBriefing()}
            disabled={brFetching}
            className="px-3 py-1.5 rounded-lg ab-btn-secondary text-[11px] font-medium inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0"
            title="Regenerate briefing"
          >
            <RotateCw className={`w-3.5 h-3.5 ${brFetching ? "animate-spin" : ""}`} strokeWidth={1.75} />
            Refresh
          </button>
        </div>

        {!briefingText && brFetching ? (
          <div className="mt-4 space-y-2 animate-pulse">
            <div className="h-3.5 rounded-md bg-elevated w-11/12" />
            <div className="h-3.5 rounded-md bg-elevated w-8/12" />
          </div>
        ) : (
          <>
            <p className="mt-3.5 text-sm text-ink-secondary leading-relaxed">
              {briefingText || "No briefing available yet — hit Refresh to generate one."}
            </p>
            {briefingHighlights.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-3.5 pt-3.5 border-t border-border">
                {briefingHighlights.map((h, i) => {
                  const Icon = BRIEFING_ICONS[h.icon] || Sparkles;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => h.link && navigate(h.link)}
                      className="px-3 py-1.5 rounded-lg bg-elevated border border-border text-[11px] font-medium text-ink-secondary hover:text-ink-text hover:border-accentBorder inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Icon className="w-3.5 h-3.5 text-accent-text" strokeWidth={1.75} />
                      {h.text}
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
      </Glass>

      {/* Asymmetric metric strip: 1 lead card + 3 secondary operational cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="ab-kpi-lead p-5 lg:col-span-5 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-white/90">Total enquiries</p>
            <p className="text-4xl font-semibold font-mono tabular text-white mt-2">{total}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3 mt-4 pt-3 border-t border-white/30 text-xs">
            <span className="text-white font-medium font-mono tabular">{automatedCount} auto-routed</span>
            <span className="text-white/60">·</span>
            <span className="text-white/95 font-medium font-mono tabular">{pendingCount} awaiting reply</span>
          </div>
        </div>

        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
          {secondaryKpis.map((k) => (
            <Glass hover key={k.label} className="p-5 flex flex-col justify-between">
              <p className="text-xs font-medium text-ink-secondary">{k.label}</p>
              <p className={`text-2xl font-semibold font-mono tabular mt-2 ${k.color}`}>{k.value}</p>
              <p className="text-xs text-ink-muted mt-2">{k.sub}</p>
            </Glass>
          ))}
        </div>
      </div>

      {/* Charts & Breakdown driven by real API data */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Glass className="p-5 lg:col-span-7 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-ink-text">Enquiries over time</h3>
              <p className="text-xs text-ink-muted mt-0.5">Daily enquiry volume from storefront and social channels</p>
            </div>
            {trendSlice.length > 0 && (
              <span className="text-xs font-mono tabular text-ink-secondary">{trendSlice.length}d</span>
            )}
          </div>

          {trendSlice.length > 0 ? (
            <div className="mt-6 flex items-end gap-2 h-40 pt-4 border-b border-border">
              {trendSlice.map((d, idx) => {
                const n = Number(val(d, "count", "total", "value") || 0);
                const pct = Math.max(6, Math.round((n / maxTrendVal) * 100));
                const rawLabel = d.date || d._id || d.label || "";
                const shortLabel = rawLabel ? String(rawLabel).slice(-5) : `D${idx + 1}`;
                return (
                  <div key={idx} className="flex-1 flex flex-col items-center justify-end h-full gap-1.5 group">
                    <span className="text-[10px] font-mono tabular text-ink-secondary opacity-0 group-hover:opacity-100 transition-opacity">
                      {n}
                    </span>
                    <div
                      className="w-full max-w-[32px] rounded-t-md transition-opacity group-hover:opacity-90"
                      style={{ height: `${pct}%`, background: "linear-gradient(180deg, var(--g1), var(--g2))" }}
                      title={`${shortLabel}: ${n}`}
                    />
                    <span className="text-[10px] font-mono tabular text-ink-muted pb-1 truncate max-w-full">
                      {shortLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="my-8 py-8 px-4 rounded-lg bg-elevated border border-border text-center">
              <p className="text-xs text-ink-secondary">No daily datapoints recorded yet for this window.</p>
              <p className="text-[11px] text-ink-muted mt-1">New storefront and WhatsApp enquiries plot here automatically.</p>
            </div>
          )}
        </Glass>

        <Glass className="p-5 lg:col-span-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-ink-text">Department distribution</h3>
            <p className="text-xs text-ink-muted mt-0.5">Live lead split by assigned desk</p>

            <div className="mt-5 space-y-4">
              {deptRows.map((dept) => {
                const pct = categories.length > 0 ? Math.round((dept.count / deptSum) * 100) : 0;
                return (
                  <div key={dept.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-ink-text">{dept.name}</span>
                      <span className="font-mono tabular font-medium" style={dept.textStyle}>
                        {dept.count} {categories.length > 0 ? `(${pct}%)` : ""}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-elevated overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${Math.max(dept.count > 0 ? 6 : 0, pct)}%`, backgroundColor: dept.colorVar }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-6 pt-3 border-t border-border flex items-center justify-between text-xs">
            <span className="text-ink-muted">Total routed</span>
            <span className="font-mono tabular font-medium text-ink-text">{total}</span>
          </div>
        </Glass>
      </div>

      {/* Recent Activity */}
      <Glass className="p-5">
        <h3 className="text-sm font-semibold text-ink-text mb-3">Recent activity</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {(executions.length ? executions.slice(0, 4) : DEMO_ENQUIRIES.slice(0, 4).map((e) => ({
            _id: e._id,
            status: "Auto-routed",
            workflowName: `${e.category} enquiry → ${e.assignedTo?.name || "Sales team"}`,
            createdAt: e.createdAt,
          }))).map((e) => (
            <div key={e._id} className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-elevated border border-border">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-accentSoft border border-accentBorder text-accent-text flex items-center justify-center shrink-0">
                  <MessageSquare className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <div className="min-w-0">
                  <p className="font-medium text-ink-text truncate">{e.workflowName || e.status || "Automation"}</p>
                  <p className="text-[11px] text-ink-muted font-mono tabular mt-0.5 truncate">
                    {e.trigger || "webhook"} · {new Date(e.startedAt || e.createdAt || Date.now()).toLocaleString("en-IN")}
                  </p>
                </div>
              </div>
              <span className={`text-[11px] font-semibold shrink-0 ${String(e.status || "").toLowerCase().includes("auto") ? "text-accent-text" : "text-status-ok"}`}>{e.status || "Done"}</span>
            </div>
          ))}
        </div>
      </Glass>
      <AskAutoBizWidget />
    </div>
  );
};

// ---------- 2. Enquiries ----------
export const ModelEnquiriesPage = () => {
  const [toast, showToast] = useToast();
  const { globalSearch } = useUIStore();
  const { user, currentWorkspace, workspace } = useAuthStore();
  const activeWs = currentWorkspace || workspace;
  const wsId = activeWs?._id || activeWs?.id;
  const isOwner =
    ["owner", "admin", "manager"].includes((user?.role || activeWs?.role || "").toLowerCase()) &&
    (user?.role || "").toLowerCase() !== "employee";

  const navigate = useNavigate();
  const [filter, setFilter] = useState("all");
  const [selectedId, setSelectedId] = useState(null);
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["md-enq", wsId],
    queryFn: () => enquiriesApi.list({ limit: 100 }),
    enabled: !!wsId,
    refetchInterval: 15000,
  });
  const enquiries = data?.data?.enquiries || data?.enquiries || [];

  const { data: membersRes } = useQuery({
    queryKey: ["md-ws-members", wsId],
    queryFn: () => enquiriesApi.getWorkspaceMembers(wsId),
    enabled: !!wsId && isOwner,
  });
  const staffMembers = (membersRes?.data?.members || membersRes?.members || []).filter(
    (m) => (!m.status || m.status === "active") && m.role !== "owner"
  );

  const draftMutation = useMutation({
    mutationFn: (id) => enquiriesApi.generateAiDraft(id),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["md-enq"] });
      queryClient.invalidateQueries({ queryKey: ["emp-enq"] });
      const src = res?.data?.source || res?.source;
      showToast(src === "gemini" ? "AI draft regenerated (Gemini)" : "AI draft updated");
    },
    onError: (e) => showToast(e?.response?.data?.message || "Failed to generate AI draft"),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }) => enquiriesApi.updateStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["md-enq"] });
      queryClient.invalidateQueries({ queryKey: ["emp-enq"] });
      queryClient.invalidateQueries({ queryKey: ["sidebar-badges"] });
      showToast("Status updated");
    },
    onError: (e) => showToast(e?.response?.data?.message || "Failed to update status"),
  });

  const assignMutation = useMutation({
    mutationFn: ({ id, payload }) => enquiriesApi.assign(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["md-enq"] });
      queryClient.invalidateQueries({ queryKey: ["md-tasks"] });
      queryClient.invalidateQueries({ queryKey: ["emp-enq"] });
      queryClient.invalidateQueries({ queryKey: ["emp-tasks"] });
      queryClient.invalidateQueries({ queryKey: ["sidebar-badges"] });
      showToast("Enquiry assignment updated");
    },
    onError: (e) => showToast(e?.response?.data?.message || "Failed to reassign enquiry"),
  });

  const q = globalSearch.trim().toLowerCase();
  const filtered = enquiries.filter((e) => {
    const statusOk = matchesStatusBucket(e.status, filter);
    const searchOk = !q || [e.name, e.email, e.phone, e.message, e.category, e.assignedTo?.name, e.metadata?.productName].some((v) => String(v || "").toLowerCase().includes(q));
    return statusOk && searchOk;
  });
  const selected = filtered.find((e) => e._id === selectedId) || filtered[0] || null;

  const inboxBasePath =
    (user?.role || "").toLowerCase() === "employee"
      ? "/employee/whatsapp"
      : "/whatsapp-inbox";

  const openWhatsApp = (targetEnquiry = selected) => {
    if (!targetEnquiry?._id) return;
    const params = new URLSearchParams({ enquiryId: String(targetEnquiry._id) });
    if (targetEnquiry.phone) params.set("phone", String(targetEnquiry.phone));
    navigate(`${inboxBasePath}?${params.toString()}`, {
      state: { enquiry: targetEnquiry },
    });
  };

  return (
    <div className="page-fade space-y-5">
      <Toast msg={toast} />
      <PageHead
        title="Customer enquiries"
        subtitle={
          isOwner
            ? "Leads captured from your storefront, QR code, and Instagram links."
            : `Department queue (${activeWs?.category || user?.department || "Assigned"}).`
        }
        actions={
          <div className="flex flex-wrap items-center gap-1 bg-surface p-1 rounded-lg border border-border text-xs font-medium">
            {[
              ["all", `All (${enquiries.length})`],
              ["new", `New (${enquiries.filter((e) => matchesStatusBucket(e.status, "new")).length})`],
              ["in_progress", `In progress (${enquiries.filter((e) => matchesStatusBucket(e.status, "in_progress")).length})`],
              ["resolved", `Resolved (${enquiries.filter((e) => matchesStatusBucket(e.status, "resolved")).length})`],
            ].map(([id, label]) => (
              <button
                key={id}
                onClick={() => setFilter(id)}
                className={`px-3 py-1.5 rounded-md font-mono tabular transition-colors duration-150 ${
                  filter === id
                    ? "bg-accentSoft text-accent-text border border-accentBorder font-semibold"
                    : "text-ink-secondary hover:text-ink-text"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 space-y-2.5 max-h-[720px] overflow-y-auto pr-1">
          {isLoading && <p className="text-xs text-ink-muted py-10 text-center">Loading enquiries…</p>}
          {!isLoading && filtered.length === 0 && <p className="text-xs text-ink-muted py-10 text-center">No enquiries match this filter.</p>}
          {filtered.map((e) => (
            <div
              key={e._id}
              role="button"
              tabIndex={0}
              onClick={() => setSelectedId(e._id)}
              onKeyDown={(ev) => {
                if (ev.key === "Enter" || ev.key === " ") setSelectedId(e._id);
              }}
              className={`w-full text-left p-4 rounded-2xl cursor-pointer transition-all duration-150 border ${
                selected?._id === e._id
                  ? "border-accent bg-elevated shadow-card"
                  : "bg-surface border-border hover:border-accentBorder shadow-card"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-ink-text text-sm truncate">{e.name}</span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium shrink-0 ${
                    isPendingStatus(e.status)
                      ? "ab-status-warn"
                      : isInProgressStatus(e.status)
                        ? "ab-status-info"
                        : "ab-status-ok"
                  }`}>
                    {(e.status || "new").replace("_", " ")}
                  </span>
                </div>
              </div>
              {e.metadata?.productName && (
                <p className="text-xs text-accent-text font-medium mt-1 truncate">{e.metadata.productName}</p>
              )}
              <p className="text-xs text-ink-secondary mt-1 line-clamp-1">“{e.message}”</p>
              <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-2.5 border-t border-border text-[11px] text-ink-secondary">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="px-2 py-0.5 rounded-md bg-elevated text-ink-secondary border border-border font-medium">
                    {e.department || e.category || "General"}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-canvas text-ink-secondary border border-border">
                    {e.assignedTo?.name || "Unassigned"}
                  </span>
                </div>
                <div className="flex items-center gap-1.5" onClick={(ev) => ev.stopPropagation()}>
                  {e.phone && (
                    <>
                      <button
                        type="button"
                        onClick={() => openWhatsApp(e)}
                        className="px-2.5 py-1 rounded-md ab-btn-primary font-semibold text-[11px] inline-flex items-center gap-1"
                      >
                        <MessageSquare className="w-3 h-3" strokeWidth={1.5} /> WhatsApp
                      </button>
                      <a
                        href={`tel:${e.phone}`}
                        className="px-2.5 py-1 rounded-md ab-btn-secondary font-medium text-[11px] inline-flex items-center gap-1 transition-colors"
                      >
                        <Phone className="w-3 h-3" strokeWidth={1.5} /> Call
                      </a>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-7 ab-card p-6 flex flex-col justify-between space-y-5">
          {!selected ? (
            <p className="text-sm text-ink-muted text-center py-16">Select an enquiry to view details.</p>
          ) : (
            <>
              <div>
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-border">
                  <div>
                    <span className="text-xs text-ink-muted">Enquiry details</span>
                    <h2 className="text-lg font-semibold text-ink-text mt-0.5">{selected.name}</h2>
                    <p className="text-sm text-ink-secondary mt-0.5 font-mono tabular">{selected.phone || "No phone"}</p>
                  </div>
                  <select value={normalizeStatus(selected.status)} disabled={statusMutation.isPending} onChange={(ev) => statusMutation.mutate({ id: selected._id, status: ev.target.value })}
                    className="bg-canvas border border-border rounded-lg px-3 py-2 text-xs font-medium text-ink-text focus:outline-none focus:border-accent">
                    {["new", "in_progress", "resolved", "completed", "delivered", "closed", "reopened"].map((s) => <option key={s} value={s}>Status: {s.replace("_", " ")}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 my-4 text-xs">
                  <div className="p-3.5 rounded-lg bg-elevated/50 border border-border">
                    <span className="text-ink-muted">Product of interest</span>
                    <p className="text-sm font-medium text-ink-text mt-1">{selected.metadata?.productName || "General enquiry"}</p>
                  </div>
                  <div className="p-3.5 rounded-lg bg-elevated/50 border border-border">
                    <span className="text-ink-muted">Department &amp; staff</span>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-surface text-ink-text border border-border font-medium">
                        {selected.category || "Others"}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-accentSoft text-accent-text border border-accentBorder font-medium">
                        {selected.assignedTo?.name || "Unassigned"}
                      </span>
                    </div>
                  </div>
                </div>

                {isOwner && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 my-4 p-3.5 rounded-lg bg-elevated/50 border border-border text-xs">
                    <div>
                      <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                        Reassign department
                      </label>
                      <select
                        value={selected.category || "Others"}
                        disabled={assignMutation.isPending}
                        onChange={(ev) => assignMutation.mutate({ id: selected._id, payload: { category: ev.target.value } })}
                        className="w-full bg-surface border border-border rounded-lg px-3 py-2 text-xs text-ink-text focus:outline-none focus:border-accent"
                      >
                        {["Sales", "Support", "Delivery", "General", "Others"].map((dept) => (
                          <option key={dept} value={dept}>{dept}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                        Reassign staff member
                      </label>
                      <select
                        value={selected.assignedTo?._id || selected.assignedTo || ""}
                        disabled={assignMutation.isPending}
                        onChange={(ev) => assignMutation.mutate({ id: selected._id, payload: { assignedTo: ev.target.value || null } })}
                        className="w-full bg-surface border border-border rounded-lg px-3 py-2 text-xs text-ink-text focus:outline-none focus:border-accent"
                      >
                        <option value="">Unassigned</option>
                        {staffMembers.map((m) => (
                          <option key={m._id} value={m._id}>
                            {m.name} ({m.department || "General"})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div className="p-4 rounded-lg bg-elevated/50 border border-border space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-ink-muted">Customer message</span>
                    {selected.aiSentiment && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${selected.aiSentiment === "positive"
                            ? "ab-status-ok"
                            : selected.aiSentiment === "negative"
                              ? "ab-status-danger"
                              : "bg-surface text-ink-secondary border border-border"
                          }`}
                      >
                        Sentiment: {selected.aiSentiment}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-ink-text leading-relaxed">“{selected.message}”</p>
                  {selected.aiSummary && (
                    <p className="text-xs text-ink-secondary pt-2 border-t border-border">
                      <span className="font-medium text-accent-text">Summary:</span> {selected.aiSummary}
                    </p>
                  )}
                </div>

                <div className="mt-4 p-4 rounded-lg bg-elevated/50 border border-border space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-ink-text">
                      Suggested reply
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={draftMutation.isPending}
                        onClick={() => draftMutation.mutate(selected._id)}
                        className="px-2.5 py-1 rounded-md ab-btn-secondary text-[11px] font-medium flex items-center gap-1 disabled:opacity-50"
                      >
                        {draftMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCw className="w-3 h-3" strokeWidth={1.5} />}
                        <span>Regenerate</span>
                      </button>
                      {selected.aiDraftReply && (
                        <button
                          type="button"
                          onClick={async () => {
                            await copyToClipboard(selected.aiDraftReply);
                            showToast("Reply copied");
                          }}
                          className="px-2.5 py-1 rounded-md bg-accentSoft hover:bg-accentBorder border border-accentBorder text-[11px] font-medium text-accent-text flex items-center gap-1"
                        >
                          <Copy className="w-3 h-3" strokeWidth={1.5} /> Copy reply
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-ink-secondary leading-relaxed">
                    {selected.aiDraftReply || "No draft generated yet — click Regenerate to create one."}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button type="button" onClick={() => openWhatsApp(selected)} className="flex-1 flex items-center justify-center gap-2 py-2.5 px-5 rounded-lg ab-btn-primary font-semibold text-sm">
                  <MessageSquare className="w-4 h-4" strokeWidth={1.5} /> Open in WhatsApp Inbox
                </button>
                {selected.phone && (
                  <a href={`tel:${selected.phone}`} className="px-4 py-2.5 rounded-lg ab-btn-secondary font-medium text-sm flex items-center gap-2 transition-colors">
                    <Phone className="w-4 h-4" strokeWidth={1.5} /> Call
                  </a>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

// ---------- 3. Tasks ----------
export const ModelTasksPage = () => {
  const [toast, showToast] = useToast();
  const { globalSearch } = useUIStore();
  const { user, currentWorkspace, workspace } = useAuthStore();
  const activeWs = currentWorkspace || workspace;
  const wsId = activeWs?._id || activeWs?.id;
  const isOwner =
    ["owner", "admin", "manager"].includes((user?.role || activeWs?.role || "").toLowerCase()) &&
    (user?.role || "").toLowerCase() !== "employee";

  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["md-tasks", wsId],
    queryFn: () => api.get("/tasks"),
    enabled: !!wsId,
    refetchInterval: 15000,
  });
  const tasks = data?.data?.tasks || data?.tasks || [];

  const { data: membersRes } = useQuery({
    queryKey: ["md-ws-members", wsId],
    queryFn: () => enquiriesApi.getWorkspaceMembers(wsId),
    enabled: !!wsId && isOwner,
  });
  const staffMembers = (membersRes?.data?.members || membersRes?.members || []).filter(
    (m) => (!m.status || m.status === "active") && m.role !== "owner"
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [taskForm, setTaskForm] = useState({
    title: "",
    description: "",
    department: "Sales",
    assignedTo: "",
    priority: "medium",
    dueDate: "",
  });

  const createMutation = useMutation({
    mutationFn: (payload) => api.post("/tasks", payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["md-tasks"] });
      queryClient.invalidateQueries({ queryKey: ["emp-tasks"] });
      queryClient.invalidateQueries({ queryKey: ["sidebar-badges"] });
      setCreateOpen(false);
      setTaskForm({ title: "", description: "", department: "Sales", assignedTo: "", priority: "medium", dueDate: "" });
      showToast("Task created & assigned");
    },
    onError: (e) => showToast(e?.response?.data?.message || "Failed to create task"),
  });

  const updateTaskMutation = useMutation({
    mutationFn: ({ id, payload }) => api.patch(`/tasks/${id}`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["md-tasks"] });
      queryClient.invalidateQueries({ queryKey: ["emp-tasks"] });
      queryClient.invalidateQueries({ queryKey: ["md-enq"] });
      queryClient.invalidateQueries({ queryKey: ["emp-enq"] });
      queryClient.invalidateQueries({ queryKey: ["sidebar-badges"] });
      showToast("Task updated");
    },
    onError: (e) => showToast(e?.response?.data?.message || "Failed to update task"),
  });

  const [activeTab, setActiveTab] = useState("Pending");

  const tq = globalSearch.trim().toLowerCase();
  const searchedTasks = tasks.filter(
    (t) =>
      !tq ||
      [t.title, t.description, t.department, t.assignedTo?.name].some((v) =>
        String(v || "").toLowerCase().includes(tq)
      )
  );

  const tabs = [
    {
      id: "Pending",
      label: "Pending",
      items: searchedTasks.filter((t) =>
        PENDING_STATUSES.includes(String(t.status || "todo").toLowerCase())
      ),
      emptyText: "No pending tasks right now",
      idleColor: "text-status-warn",
    },
    {
      id: "In Progress",
      label: "In Progress",
      items: searchedTasks.filter((t) =>
        IN_PROGRESS_STATUSES.includes(String(t.status || "todo").toLowerCase())
      ),
      emptyText: "No tasks currently in progress",
      idleColor: "text-status-info",
    },
    {
      id: "Completed",
      label: "Completed",
      items: searchedTasks.filter((t) =>
        COMPLETED_STATUSES.includes(String(t.status || "todo").toLowerCase())
      ),
      emptyText: "No completed tasks yet",
      idleColor: "text-status-ok",
    },
  ];

  const currentTab = tabs.find((tab) => tab.id === activeTab) || tabs[0];
  const activeItems = currentTab.items;

  const handleCreateSubmit = (e) => {
    e.preventDefault();
    if (!taskForm.title.trim()) {
      showToast("Task title is required");
      return;
    }
    createMutation.mutate({
      title: taskForm.title.trim(),
      description: taskForm.description.trim() || undefined,
      department: taskForm.department,
      assignedTo: taskForm.assignedTo || null,
      priority: taskForm.priority,
      dueDate: taskForm.dueDate || undefined,
    });
  };

  return (
    <div className="page-fade space-y-5">
      <Toast msg={toast} />
      <PageHead
        title="Staff tasks"
        subtitle={
          isOwner
            ? "Track daily follow-ups, deliveries, and service visits assigned to your team."
            : `Department tasks (${activeWs?.category || user?.department || "Assigned"}).`
        }
        actions={
          isOwner ? (
            <button onClick={() => setCreateOpen(true)} className="px-4 py-2 rounded-lg ab-btn-primary font-semibold text-xs">
              + Assign task
            </button>
          ) : null
        }
      />

      <Glass className="overflow-hidden">
        {/* Horizontal Status Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1 px-4 pt-3 border-b border-border">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2.5 text-xs font-medium transition-colors duration-150 rounded-t-lg border-b-2 -mb-px ${
                  isActive
                    ? "bg-elevated text-accent-text border-accent font-semibold"
                    : `${tab.idleColor} border-transparent hover:text-ink-text hover:bg-elevated/40`
                }`}
              >
                <span>{tab.label}</span>{" "}
                <span className={`font-mono tabular ${isActive ? "text-accent-text" : "text-ink-muted"}`}>
                  ({tab.items.length})
                </span>
              </button>
            );
          })}
        </div>

        {/* Unified Full-Width Responsive Task Grid */}
        <div className="p-5">
          {isLoading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-ink-muted">
              <Loader2 className="w-4 h-4 animate-spin text-accent-text" />
              <span>Loading tasks…</span>
            </div>
          ) : activeItems.length === 0 ? (
            <div className="py-10 text-center space-y-1.5">
              <p className="text-sm font-medium text-ink-secondary">No tasks</p>
              <p className="text-xs text-ink-muted">{currentTab.emptyText}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {activeItems.map((t) => (
                <div key={t._id} className="p-4 ab-card ab-card-hover bg-elevated/40 flex flex-col justify-between gap-3">
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-sm font-medium text-ink-text leading-snug">{t.title}</h4>
                      <span className="shrink-0 px-2 py-0.5 rounded-md bg-elevated text-ink-secondary border border-border text-[11px]">
                        {t.department || "General"}
                      </span>
                    </div>
                    {t.description && <p className="text-xs text-ink-secondary leading-relaxed">{t.description}</p>}
                  </div>

                  <div className="space-y-2.5 pt-1">
                    {isOwner && (
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={t.department || "General"}
                          disabled={updateTaskMutation.isPending}
                          onChange={(ev) => updateTaskMutation.mutate({ id: t._id, payload: { department: ev.target.value } })}
                          aria-label="Reassign task department"
                          className="bg-surface border border-border rounded-md px-2 py-1.5 text-[11px] text-ink-text focus:outline-none focus:border-accent"
                        >
                          {["Sales", "Support", "Delivery", "General", "Others"].map((d) => (
                            <option key={d} value={d}>{d}</option>
                          ))}
                        </select>
                        <select
                          value={t.assignedTo?._id || t.assignedTo || ""}
                          disabled={updateTaskMutation.isPending}
                          onChange={(ev) => updateTaskMutation.mutate({ id: t._id, payload: { assignedTo: ev.target.value || null } })}
                          aria-label="Reassign task staff"
                          className="bg-surface border border-border rounded-md px-2 py-1.5 text-[11px] text-ink-text focus:outline-none focus:border-accent"
                        >
                          <option value="">Unassigned</option>
                          {staffMembers.map((m) => (
                            <option key={m._id} value={m._id}>{m.name}</option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-border text-[11px] text-ink-muted">
                      <span>Staff: <strong className="font-medium text-ink-text">{t.assignedTo?.name || "Unassigned"}</strong></span>
                      <div className="flex items-center gap-2.5">
                        {activeTab === "Pending" && (
                          <button
                            type="button"
                            onClick={() => updateTaskMutation.mutate({ id: t._id, payload: { status: "in_progress" } })}
                            disabled={updateTaskMutation.isPending}
                            className="text-status-info font-medium hover:opacity-80 transition-opacity"
                          >
                            Start
                          </button>
                        )}
                        {activeTab === "In Progress" && (
                          <>
                            <button
                              type="button"
                              onClick={() => updateTaskMutation.mutate({ id: t._id, payload: { status: "pending" } })}
                              disabled={updateTaskMutation.isPending}
                              className="text-status-warn font-medium hover:opacity-80 transition-opacity"
                            >
                              Pending
                            </button>
                            <button
                              type="button"
                              onClick={() => updateTaskMutation.mutate({ id: t._id, payload: { status: "done" } })}
                              disabled={updateTaskMutation.isPending}
                              className="text-status-ok font-medium hover:opacity-80 transition-opacity"
                            >
                              Complete
                            </button>
                          </>
                        )}
                        {activeTab === "Completed" && (
                          <button
                            type="button"
                            onClick={() => updateTaskMutation.mutate({ id: t._id, payload: { status: "in_progress" } })}
                            disabled={updateTaskMutation.isPending}
                            className="text-ink-secondary font-medium hover:text-ink-text transition-colors"
                          >
                            Reopen
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Glass>

      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setCreateOpen(false)}>
          <div className="ab-card w-full max-w-md p-6 space-y-4 page-fade" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-ink-text">Assign task</h3>
              <button onClick={() => setCreateOpen(false)} className="text-ink-secondary hover:text-ink-text"><X className="w-4 h-4" strokeWidth={1.5} /></button>
            </div>
            <form onSubmit={handleCreateSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1.5">Task title *</label>
                <input
                  required
                  value={taskForm.title}
                  onChange={(e) => setTaskForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. Call customer for AC quote"
                  className="w-full px-3.5 py-2.5 bg-canvas border border-border rounded-lg text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1.5">Description</label>
                <textarea
                  rows={2}
                  value={taskForm.description}
                  onChange={(e) => setTaskForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Instructions for staff..."
                  className="w-full px-3.5 py-2.5 bg-canvas border border-border rounded-lg text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent resize-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">Department</label>
                  <select
                    value={taskForm.department}
                    onChange={(e) => setTaskForm((f) => ({ ...f, department: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-canvas border border-border rounded-lg text-ink-text focus:outline-none focus:border-accent"
                  >
                    {["Sales", "Support", "Delivery", "General"].map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">Assign staff</label>
                  <select
                    value={taskForm.assignedTo}
                    onChange={(e) => setTaskForm((f) => ({ ...f, assignedTo: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-canvas border border-border rounded-lg text-ink-text focus:outline-none focus:border-accent"
                  >
                    <option value="">Unassigned</option>
                    {staffMembers.map((m) => (
                      <option key={m._id} value={m._id}>{m.name} ({m.department || "General"})</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">Priority</label>
                  <select
                    value={taskForm.priority}
                    onChange={(e) => setTaskForm((f) => ({ ...f, priority: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-canvas border border-border rounded-lg text-ink-text focus:outline-none focus:border-accent"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">Due date</label>
                  <input
                    type="date"
                    value={taskForm.dueDate}
                    onChange={(e) => setTaskForm((f) => ({ ...f, dueDate: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-canvas border border-border rounded-lg text-ink-text focus:outline-none focus:border-accent"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="w-full py-2.5 rounded-lg ab-btn-primary font-semibold text-sm disabled:opacity-50"
              >
                {createMutation.isPending ? "Assigning…" : "Assign task"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

// ---------- 4. Products & Services ----------
const INITIAL_PRODUCT_FORM = {
  name: "",
  price: "",
  category: "General",
  imageUrl: "",
  description: "",
  stockStatus: "in_stock",
  isAvailable: true,
  includeInAutoStory: true,
  postStoryNow: true,
};

const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const ProductCardImage = ({ src, alt }) => {
  const [failed, setFailed] = useState(false);
  const resolved = toProductThumbUrl(src);
  if (!resolved || failed) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-ink-muted">
        <Package className="w-8 h-8" strokeWidth={1.5} />
        <span className="text-[11px] font-medium text-ink-muted">No image</span>
      </div>
    );
  }
  return (
    <img
      src={resolved}
      alt={alt || "Product image"}
      loading="lazy"
      onError={() => setFailed(true)}
      className="w-full h-full object-contain p-2"
    />
  );
};

export const ModelProductsPage = () => {
  const [toast, showToast] = useToast();
  const { globalSearch } = useUIStore();
  const queryClient = useQueryClient();
  const { user, currentWorkspace, workspace, workspaces, setWorkspace } = useAuthStore();
  const activeWs = currentWorkspace || workspace;
  const wsId = activeWs?._id || activeWs?.id;

  const { data, isLoading } = useQuery({
    queryKey: ["md-products", wsId],
    queryFn: () => productsApi.list({ includeUnavailable: "true" }),
    enabled: Boolean(wsId || user),
    refetchInterval: 15000,
  });
  const products = data?.data?.products || data?.products || [];

  const { data: orgRes } = useQuery({
    queryKey: ["md-org", wsId],
    queryFn: () => (wsId ? productsApi.getWorkspace(wsId) : api.get("/organization/me")),
    enabled: Boolean(user),
  });
  const orgFromApi =
    orgRes?.data?.workspace ||
    orgRes?.workspace ||
    orgRes?.data?.workspaces?.[0] ||
    orgRes?.workspaces?.[0] ||
    null;

  const orgSlug =
    orgFromApi?.slug ||
    activeWs?.slug ||
    user?.organization?.slug ||
    workspaces?.[0]?.slug ||
    "";

  const storeUrl = orgSlug ? `${window.location.origin}/store/${orgSlug}` : "";
  const pq = globalSearch.trim().toLowerCase();
  const visibleProducts = products.filter((p) => !pq || [p.name, p.category, p.description].some((v) => String(v || "").toLowerCase().includes(pq)));
  const [formOpen, setFormOpen] = useState(false);
  const [copiedProductId, setCopiedProductId] = useState(null);
  const [copiedStore, setCopiedStore] = useState(false);
  const [postingProductId, setPostingProductId] = useState(null);
  const [deletingProductId, setDeletingProductId] = useState(null);
  const [form, setForm] = useState(INITIAL_PRODUCT_FORM);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState("");
  const [formError, setFormError] = useState("");

  const { data: asRes } = useQuery({
    queryKey: ["md-as", wsId],
    queryFn: productsApi.getAutoStorySettings,
    enabled: Boolean(wsId || user),
  });
  const asSettings = asRes?.data?.settings || asRes?.settings || {};
  const metaCreds = asSettings.metaCredentials || {};

  useEffect(() => {
    return () => {
      if (imagePreviewUrl) {
        URL.revokeObjectURL(imagePreviewUrl);
      }
    };
  }, [imagePreviewUrl]);

  const clearSelectedImage = () => {
    if (imagePreviewUrl) {
      URL.revokeObjectURL(imagePreviewUrl);
    }
    setImageFile(null);
    setImagePreviewUrl("");
  };

  const analyzeImageMutation = useMutation({
    mutationFn: (fd) => productsApi.analyzeImage(fd),
    onSuccess: (res) => {
      const payload = res?.data || res || {};
      const isGenericMock = payload.source === "mock" && payload.name === "Featured Product";
      if (!isGenericMock) {
        setForm((f) => ({
          ...f,
          ...(payload.name ? { name: payload.name } : {}),
          ...(payload.category ? { category: payload.category } : {}),
          ...(payload.description ? { description: payload.description } : {}),
        }));
      }
      showToast(
        payload.source === "gemini"
          ? "Photo analyzed with Gemini Vision — details filled!"
          : isGenericMock
          ? "Image uploaded — enter product details below"
          : "Product name & description auto-filled"
      );
    },
    onError: () => {
      /* non-blocking: user can still type details manually */
    },
  });

  const handleImageFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isValidType =
      ALLOWED_IMAGE_TYPES.has(file.type) || /\.(jpe?g|png|webp)$/i.test(file.name || "");
    if (!isValidType) {
      setFormError("Only JPG, PNG, and WEBP images are allowed.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_PRODUCT_IMAGE_BYTES) {
      setFormError("Image file size must be 5 MB or less.");
      e.target.value = "";
      return;
    }
    setFormError("");
    if (imagePreviewUrl) {
      URL.revokeObjectURL(imagePreviewUrl);
    }
    setImageFile(file);
    setImagePreviewUrl(URL.createObjectURL(file));

    const analyzeFd = new FormData();
    analyzeFd.append("image", file);
    analyzeImageMutation.mutate(analyzeFd);
  };

  const resetProductModal = () => {
    setForm(INITIAL_PRODUCT_FORM);
    clearSelectedImage();
    setFormError("");
    setFormOpen(false);
  };

  const resolveOrgSlug = async () => {
    if (orgSlug) return orgSlug;
    try {
      const res = await api.get("/organization/me");
      const list = res?.data?.workspaces || res?.workspaces || [];
      const match = list.find((w) => (w._id || w.id) === wsId) || list[0];
      if (match?.slug) {
        setWorkspace(match);
        return match.slug;
      }
    } catch {
      /* ignore */
    }
    return "";
  };

  const submitProduct = () => {
    if (!form.name.trim()) { setFormError("Product name is required"); return; }
    if (!form.price || Number(form.price) <= 0) { setFormError("Enter a valid price"); return; }
    setFormError("");

    if (imageFile) {
      const fd = new FormData();
      fd.append("image", imageFile);
      fd.append("name", form.name.trim());
      fd.append("price", String(Number(form.price)));
      fd.append("category", form.category.trim() || "General");
      fd.append("imageUrl", form.imageUrl.trim());
      fd.append("description", form.description.trim());
      fd.append("stockStatus", form.stockStatus);
      fd.append("isAvailable", String(Boolean(form.isAvailable)));
      fd.append("includeInAutoStory", String(Boolean(form.includeInAutoStory)));
      fd.append("postStoryNow", String(Boolean(form.postStoryNow)));
      createMutation.mutate(fd);
      return;
    }

    createMutation.mutate({
      name: form.name.trim(),
      price: Number(form.price),
      category: form.category.trim() || "General",
      imageUrl: form.imageUrl.trim(),
      description: form.description.trim(),
      stockStatus: form.stockStatus,
      isAvailable: form.isAvailable,
      includeInAutoStory: form.includeInAutoStory,
      postStoryNow: form.postStoryNow,
    });
  };

  const createMutation = useMutation({
    mutationFn: (data) => productsApi.create(data),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["md-products"] });
      queryClient.invalidateQueries({ queryKey: ["md-as", wsId] });
      const storyStatus = res?.data?.storyStatus || res?.storyStatus;
      resetProductModal();
      if (storyStatus === "queued") {
        showToast("Product added. Story & Reel are being posted!");
      } else if (storyStatus === "token_expired") {
        showToast("Product added, but Instagram token expired! Update token in Integrations.");
      } else if (storyStatus === "not_connected") {
        showToast("Product added. Connect Instagram in Integrations to post stories");
      } else {
        showToast("Product added — auto-story rotation updated");
      }
    },
    onError: (e) => {
      const details = e?.response?.data?.details;
      const detailMsg =
        Array.isArray(details) && details.length
          ? details.map((d) => (d.field ? `${d.field}: ${d.message}` : d.message)).join(", ")
          : "";
      setFormError(detailMsg || e?.response?.data?.message || e?.message || "Failed to add product");
    },
  });

  const postStoryMutation = useMutation({
    mutationFn: (productId) => {
      setPostingProductId(productId);
      return productsApi.postStoryNow(productId);
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["md-products"] });
      queryClient.invalidateQueries({ queryKey: ["md-as", wsId] });
      const payload = res?.data || res || {};
      const errs = payload.errors || payload.results?.errors || [];
      if (payload.storyPosted && payload.reelPosted) {
        showToast("Posted to Instagram Story & Reel!");
      } else if (payload.storyPosted || payload.reelPosted) {
        showToast("Published to Instagram! (Check Integrations logs for partial details)");
      } else if (errs.length > 0) {
        const isExpired = errs.some((m) => /session has expired|access token/i.test(String(m)));
        showToast(
          isExpired
            ? "Meta Access Token expired! Update token in Integrations."
            : errs[0]
        );
      } else {
        showToast("Story & Reel publishing completed");
      }
    },
    onError: (e) => {
      queryClient.invalidateQueries({ queryKey: ["md-as", wsId] });
      showToast(e?.response?.data?.message || "Could not post Story & Reel");
    },
    onSettled: () => setPostingProductId(null),
  });

  const deleteMutation = useMutation({
    mutationFn: (productId) => {
      setDeletingProductId(productId);
      return productsApi.remove(productId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["md-products"] });
      showToast("Product deleted");
    },
    onError: (e) => showToast(e?.response?.data?.message || "Failed to delete product"),
    onSettled: () => setDeletingProductId(null),
  });

  const handleDeleteProduct = (product) => {
    if (!window.confirm(`Delete "${product.name}" from your product catalog?`)) return;
    deleteMutation.mutate(product._id);
  };

  const aiDescribeMutation = useMutation({
    mutationFn: (payload) => productsApi.aiDescribe(payload),
    onSuccess: (res) => {
      const payload = res?.data || res || {};
      if (payload.description) {
        setForm((f) => ({ ...f, description: payload.description }));
      }
      showToast(payload.source === "gemini" ? "Generated with Gemini AI" : "AI description generated");
    },
    onError: (e) => setFormError(e?.response?.data?.message || "Could not generate description"),
  });

  const handleGenerateWithAI = () => {
    if (!form.name.trim()) {
      setFormError("Enter a Product Name first to generate description with AI");
      return;
    }
    setFormError("");
    aiDescribeMutation.mutate({
      name: form.name.trim(),
      category: form.category.trim() || "General",
      ...(form.price !== "" ? { price: Number(form.price) } : {}),
    });
  };

  const handleCopyStoreLink = async () => {
    const slug = await resolveOrgSlug();
    if (!slug) {
      showToast("Failed: Store slug unavailable. Please refresh.");
      return;
    }
    const url = `${window.location.origin}/store/${slug}`;
    await copyToClipboard(url);
    setCopiedStore(true);
    showToast("Store link copied");
    setTimeout(() => setCopiedStore(false), 2500);
  };

  const handleCopyDirectLink = async (productId) => {
    const slug = await resolveOrgSlug();
    if (!slug) {
      showToast("Failed: Store slug unavailable. Please refresh.");
      return;
    }
    const directUrl = `${window.location.origin}/store/${slug}?productId=${productId}`;
    await copyToClipboard(directUrl);
    setCopiedProductId(productId);
    showToast("Direct enquiry link copied!");
    setTimeout(() => setCopiedProductId((curr) => (curr === productId ? null : curr)), 2500);
  };

  const downloadQr = async () => {
    const slug = await resolveOrgSlug();
    if (!slug) { showToast("Store slug unavailable"); return; }
    const url = await QRCode.toDataURL(`${window.location.origin}/store/${slug}`, { width: 480, margin: 2 });
    const a = document.createElement("a");
    a.href = url; a.download = `${slug}-store-qr.png`; a.click();
    showToast("Store QR downloaded");
  };

  return (
    <div className="page-fade space-y-5">
      <Toast msg={toast} />
      <PageHead
        title="Products & services"
        subtitle="Adding a product updates your QR storefront and daily Instagram rotation."
        actions={
          <>
            <button onClick={downloadQr} className="px-3.5 py-2 rounded-lg ab-btn-secondary text-xs font-medium flex items-center gap-1.5 transition-colors">
              <Download className="w-3.5 h-3.5 text-ink-secondary" strokeWidth={1.5} /> Store QR
            </button>
            <button onClick={() => setFormOpen(true)} className="px-4 py-2 rounded-lg ab-btn-primary font-semibold text-xs flex items-center gap-1.5">
              <Plus className="w-4 h-4" strokeWidth={1.5} /> Add product
            </button>
          </>
        }
      />
      <Glass className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-ink-secondary">Public storefront link</p>
          <code className="text-xs font-mono text-accent-text break-all">{storeUrl || "Resolving storefront link…"}</code>
        </div>
        <button onClick={handleCopyStoreLink} className="px-3.5 py-2 rounded-lg ab-btn-secondary text-xs font-medium flex items-center gap-1.5 transition-colors">
          {copiedStore ? <><Check className="w-3.5 h-3.5 text-status-ok" strokeWidth={1.5} /> Copied</> : <><Copy className="w-3.5 h-3.5 text-ink-secondary" strokeWidth={1.5} /> Copy link</>}
        </button>
      </Glass>
      {metaCreds.status === "error" && (
        <div className="rounded-xl ab-status-warn px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            <span>Instagram / Meta Access Token expired — reconnect in Integrations so new products auto-post to Story &amp; Reel.</span>
          </div>
          <a href="/integrations" className="px-3 py-1.5 rounded-lg ab-btn-primary font-semibold transition-colors">
            Update token
          </a>
        </div>
      )}
      {isLoading ? (
        <div className="py-12 flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-accent-text" /></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {visibleProducts.map((p) => {
            const isCopied = copiedProductId === p._id;
            const isPosting = postingProductId === p._id;
            const isDeleting = deletingProductId === p._id;
            return (
              <Glass hover key={p._id} className="overflow-hidden flex flex-col justify-between">
                <div>
                  <div className="h-44 bg-elevated/60 border-b border-border relative overflow-hidden">
                    <ProductCardImage src={p.imageUrl} alt={p.name} />
                    <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2 pointer-events-none">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-surface/90 text-ink-secondary border border-border">
                        Auto-story ready
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-surface/90 ${
                        p.stockStatus === "out_of_stock"
                          ? "ab-status-danger"
                          : "ab-status-ok"
                      }`}>
                        {p.stockStatus === "out_of_stock" ? "Out of stock" : "In stock"}
                      </span>
                    </div>
                  </div>
                  <div className="p-4">
                    <span className="text-xs text-ink-secondary">{p.category}</span>
                    <h3 className="text-base font-semibold text-ink-text mt-0.5 truncate">{p.name}</h3>
                    <p className="text-lg font-semibold font-mono tabular text-accent-text mt-1">
                      ₹{Number(p.price || 0).toLocaleString("en-IN")}
                    </p>
                  </div>
                </div>
                <div className="px-4 pb-4 space-y-2">
                  <button
                    type="button"
                    onClick={() => handleCopyDirectLink(p._id)}
                    className={`w-full py-2 px-3 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors duration-150 ${isCopied
                      ? "ab-status-ok"
                      : "ab-btn-secondary"
                      }`}
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-status-ok" strokeWidth={1.5} /> Link copied
                      </>
                    ) : (
                      <>
                        <Link2 className="w-3.5 h-3.5 text-ink-secondary" strokeWidth={1.5} /> Copy direct enquiry link
                      </>
                    )}
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isPosting || isDeleting}
                      onClick={() => postStoryMutation.mutate(p._id)}
                      className="flex-1 py-2 px-3 rounded-lg ab-btn-secondary text-xs font-medium flex items-center justify-center gap-1.5 transition-colors duration-150 disabled:opacity-50"
                    >
                      {isPosting ? <Loader2 className="w-3.5 h-3.5 animate-spin text-accent-text" /> : <Send className="w-3.5 h-3.5 text-accent-text" strokeWidth={1.5} />}
                      <span>{isPosting ? "Posting…" : "Post Story & Reel"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isDeleting || isPosting}
                      onClick={() => handleDeleteProduct(p)}
                      aria-label={`Delete ${p.name}`}
                      className="py-2 px-3 rounded-lg ab-status-danger text-xs font-medium flex items-center justify-center gap-1 transition-opacity hover:opacity-85 disabled:opacity-50"
                    >
                      {isDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />}
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </Glass>
            );
          })}
          {products.length === 0 && <p className="text-xs text-ink-muted col-span-full text-center py-10">No products yet — add your first product to open the catalog.</p>}
        </div>
      )}

      {formOpen && createPortal(
        <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4" onClick={resetProductModal}>
          <div className="ab-card w-full max-w-lg max-h-[88vh] overflow-y-auto shadow-2xl page-fade" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-border sticky top-0 bg-surface z-10">
              <div>
                <h3 className="text-base font-semibold text-ink-text">Add new product</h3>
                <p className="text-xs text-ink-muted mt-0.5">Upload a photo and AutoBiz suggests name and highlights</p>
              </div>
              <button type="button" onClick={resetProductModal} className="p-1 text-ink-secondary hover:text-ink-text rounded-lg hover:bg-elevated"><X className="w-4 h-4" strokeWidth={1.5} /></button>
            </div>
            <div className="p-6 space-y-4">
              {formError && <div className="px-3.5 py-2.5 rounded-lg ab-status-danger text-xs font-medium">{formError}</div>}

              <div className="space-y-2.5">
                <label className="block text-xs font-medium text-ink-secondary">Product photo</label>
                {imagePreviewUrl ? (
                  <div className="relative rounded-lg border border-border bg-elevated/40 p-3 flex items-center gap-3">
                    <img src={imagePreviewUrl} alt="Preview" className="w-16 h-16 rounded-lg object-contain bg-surface shrink-0 border border-border" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-ink-text truncate">{imageFile?.name}</p>
                      <p className="text-[11px] text-ink-secondary flex items-center gap-1.5 mt-0.5">
                        {analyzeImageMutation.isPending ? (
                          <>
                            <Loader2 className="w-3 h-3 animate-spin text-accent-text" />
                            <span className="text-accent-text">Reading product photo…</span>
                          </>
                        ) : imageFile ? (
                          `${(imageFile.size / (1024 * 1024)).toFixed(2)} MB`
                        ) : (
                          "Ready to upload"
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={clearSelectedImage}
                      className="px-2.5 py-1.5 rounded-lg ab-status-danger text-xs font-medium inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} /> Remove
                    </button>
                  </div>
                ) : (
                  <label className="flex items-center justify-center gap-2 px-4 py-4 rounded-lg border border-dashed border-border2 hover:border-accent bg-elevated/40 hover:bg-elevated text-xs font-medium text-ink-secondary hover:text-ink-text cursor-pointer transition-colors">
                    <Upload className="w-4 h-4 text-accent-text" strokeWidth={1.5} />
                    <span>Upload JPG, PNG, or WEBP (max 5 MB)</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      onChange={handleImageFileChange}
                      className="hidden"
                    />
                  </label>
                )}
                <input
                  type="url"
                  value={form.imageUrl}
                  onChange={(e) => setForm((f) => ({ ...f, imageUrl: e.target.value }))}
                  placeholder="Or paste an image URL"
                  className="w-full px-3.5 py-2.5 bg-canvas border border-border rounded-lg text-sm text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1.5">Product name *</label>
                <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Samsung 1.5 Ton AC"
                  className="w-full px-3.5 py-2.5 bg-canvas border border-border rounded-lg text-sm text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">Price (₹) *</label>
                  <input type="number" min="0" step="1" value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))} placeholder="38990"
                    className="w-full px-3.5 py-2.5 bg-canvas border border-border rounded-lg text-sm font-mono tabular text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">Category</label>
                  <input value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} placeholder="Air Conditioners"
                    className="w-full px-3.5 py-2.5 bg-canvas border border-border rounded-lg text-sm text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent" />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-ink-secondary">Short description</label>
                  <button
                    type="button"
                    disabled={aiDescribeMutation.isPending}
                    onClick={handleGenerateWithAI}
                    className="px-2.5 py-1 rounded-md bg-elevated hover:bg-border border border-border text-[11px] font-medium text-accent-text flex items-center gap-1 disabled:opacity-50 transition-colors"
                  >
                    {aiDescribeMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCw className="w-3 h-3" strokeWidth={1.5} />}
                    <span>Suggest copy</span>
                  </button>
                </div>
                <textarea rows={2} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Key highlights..."
                  className="w-full px-3.5 py-2.5 bg-canvas border border-border rounded-lg text-sm text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent resize-none" />
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1.5">Availability</label>
                <select value={form.stockStatus} onChange={(e) => setForm((f) => ({ ...f, stockStatus: e.target.value }))}
                  className="w-full px-3.5 py-2.5 bg-canvas border border-border rounded-lg text-sm text-ink-text focus:outline-none focus:border-accent">
                  <option value="in_stock">In stock</option><option value="out_of_stock">Out of stock</option><option value="preorder">Pre-order</option>
                </select>
              </div>

              <div className="flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-ink-secondary cursor-pointer">
                  <input type="checkbox" checked={form.isAvailable} onChange={(e) => setForm((f) => ({ ...f, isAvailable: e.target.checked }))} className="w-4 h-4 rounded accent-[var(--acc)]" /> Show in public catalog
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-ink-secondary cursor-pointer">
                  <input type="checkbox" checked={form.includeInAutoStory} onChange={(e) => setForm((f) => ({ ...f, includeInAutoStory: e.target.checked }))} className="w-4 h-4 rounded accent-[var(--acc)]" /> Include in auto-story rotation
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-ink-secondary cursor-pointer">
                  <input type="checkbox" checked={form.postStoryNow} onChange={(e) => setForm((f) => ({ ...f, postStoryNow: e.target.checked }))} className="w-4 h-4 rounded accent-[var(--acc)]" /> Post to Instagram story now
                </label>
              </div>

              <button type="button" onClick={submitProduct} disabled={createMutation.isPending}
                className="w-full py-2.5 rounded-lg ab-btn-primary text-sm font-semibold disabled:opacity-50">
                {createMutation.isPending ? (imageFile ? "Uploading…" : "Saving…") : "Add product"}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

// ---------- 5. AI Assistant (Workflows consolidated) ----------
export const ModelAIAssistantPage = () => {
  const queryClient = useQueryClient();
  const [toast, showToast] = useToast();
  const { data } = useQuery({ queryKey: ["md-as"], queryFn: productsApi.getAutoStorySettings });
  const settings = data?.data?.settings || data?.settings || {};
  const meta = settings.metaCredentials || {};
  const mutation = useMutation({
    mutationFn: productsApi.updateAutoStorySettings,
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["md-as"] }); showToast("Automation rule updated"); },
  });
  const patch = (p) => mutation.mutate({
    enabled: settings.enabled ?? false,
    postHour: settings.postHour ?? 10,
    postToInstagram: settings.postToInstagram ?? true,
    postToFacebook: settings.postToFacebook ?? true,
    ...p,
  });
  const RuleSwitch = ({ title, sub, checked, onChange }) => (
    <label className="flex items-center justify-between p-3.5 rounded-lg bg-elevated/40 border border-border cursor-pointer hover:border-accentBorder transition-colors">
      <div><p className="text-sm font-medium text-ink-text">{title}</p><p className="text-xs text-ink-secondary mt-0.5">{sub}</p></div>
      <input type="checkbox" checked={!!checked} onChange={onChange} className="w-4 h-4 rounded accent-[var(--acc)]" />
    </label>
  );
  return (
    <div className="page-fade space-y-5">
      <Toast msg={toast} />
      <PageHead title="AI assistant & rules" subtitle="Department routing rules and scheduled social publishing." />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Glass className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink-text">Lead auto-routing rules</h3>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium ab-status-ok">Active</span>
          </div>
          <p className="text-xs text-ink-secondary">Incoming customer enquiries are classified and assigned to the matching desk.</p>
          {[
            ["New product / price / EMI", "Sales desk", "bg-accentSoft text-accent-text border-accentBorder"],
            ["Repair / service / complaint", "Support desk", "ab-status-info"],
            ["Repeat buyer", "Assigned staff continuity", "ab-status-warn"],
          ].map(([cond, target, cls]) => (
            <div key={cond} className="p-3.5 rounded-lg bg-elevated/40 border border-border flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-ink-secondary">If enquiry is <strong className="font-medium text-ink-text">{cond}</strong></span>
              <span className={`px-2.5 py-1 rounded-md border font-medium ${cls}`}>{target}</span>
            </div>
          ))}
        </Glass>
        <Glass className="p-5 space-y-3">
          <h3 className="text-sm font-semibold text-ink-text">Publishing &amp; deduplication switches</h3>
          <RuleSwitch title="Daily story auto-posting" sub="Publish one product story every day at the scheduled hour."
            checked={settings.enabled} onChange={() => patch({ enabled: !settings.enabled })} />
          <RuleSwitch title="Instagram Story" sub="Publish to connected Instagram Business account."
            checked={settings.postToInstagram} onChange={() => patch({ postToInstagram: !settings.postToInstagram })} />
          <RuleSwitch title="Facebook Story" sub="Publish to connected Facebook Page."
            checked={settings.postToFacebook} onChange={() => patch({ postToFacebook: !settings.postToFacebook })} />
          <RuleSwitch title="Duplicate enquiry prevention" sub="Merge repeat messages from the same number within 24 hours."
            checked onChange={() => showToast("Duplicate prevention is active")} />
          {meta.status !== "connected" && <p className="text-xs text-status-warn">Connect Meta in Integrations to enable story switches.</p>}
        </Glass>
      </div>
    </div>
  );
};

// ---------- 6. Integrations ----------
export const ModelIntegrationsPage = () => {
  const [toast, showToast] = useToast();
  const { currentWorkspace } = useAuthStore();
  const queryClient = useQueryClient();
  const { data: as } = useQuery({ queryKey: ["md-as-int"], queryFn: productsApi.getAutoStorySettings });
  const { data: logsRes } = useQuery({
    queryKey: ["md-as-logs"],
    queryFn: () => productsApi.getAutoStoryLogs({ limit: 5 }),
    refetchInterval: 10000,
  });
  const settings = as?.data?.settings || as?.settings || {};
  const meta = settings.metaCredentials || {};
  const storyLogs = logsRes?.data?.logs || logsRes?.logs || [];

  const [fbPageId, setFbPageId] = useState("");
  const [igAccountId, setIgAccountId] = useState("");
  const [pageToken, setPageToken] = useState("");
  const [metaError, setMetaError] = useState("");
  const [wa, setWa] = useState(currentWorkspace?.storeSettings?.whatsappNumber || "");

  useEffect(() => {
    if (meta.facebookPageId) setFbPageId(meta.facebookPageId);
    if (meta.instagramBusinessAccountId) setIgAccountId(meta.instagramBusinessAccountId);
  }, [meta.facebookPageId, meta.instagramBusinessAccountId]);

  const saveMetaMutation = useMutation({
    mutationFn: (payload) => productsApi.saveMetaCredentials(payload),
    onSuccess: (res) => {
      setMetaError("");
      setPageToken("");
      queryClient.invalidateQueries({ queryKey: ["md-as-int"] });
      queryClient.invalidateQueries({ queryKey: ["md-as"] });
      const test = res?.data?.test || res?.test || {};
      showToast(
        test.igUsername
          ? `Connected! Page: ${test.pageName || "OK"} • IG: @${test.igUsername}`
          : `Connected to ${test.pageName || "Meta Page"}`
      );
    },
    onError: (e) => {
      const msg = e?.response?.data?.message || "Failed to connect Meta credentials";
      setMetaError(msg);
      showToast(msg);
    },
  });

  const testMetaMutation = useMutation({
    mutationFn: () => productsApi.testMetaConnection(),
    onSuccess: (res) => {
      setMetaError("");
      queryClient.invalidateQueries({ queryKey: ["md-as-int"] });
      const t = res?.data?.test || res?.test || {};
      showToast(t.connected ? `Connection OK (${t.igUsername ? `@${t.igUsername}` : t.pageName})` : t.error || "Connection failed");
    },
    onError: (e) => showToast(e?.response?.data?.message || "Connection test failed"),
  });

  const waMutation = useMutation({
    mutationFn: (whatsappNumber) => productsApi.updateStoreSettings(currentWorkspace?._id, { whatsappNumber }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["md-as-int"] }); showToast("WhatsApp number saved"); },
    onError: (e) => showToast(e?.response?.data?.message || "Failed to save"),
  });

  const handleSaveMeta = (e) => {
    e.preventDefault();
    if (!fbPageId.trim() || !pageToken.trim()) {
      setMetaError("Facebook Page ID and Page Access Token are required.");
      return;
    }
    setMetaError("");
    saveMetaMutation.mutate({
      facebookPageId: fbPageId.trim(),
      instagramBusinessAccountId: igAccountId.trim(),
      pageAccessToken: pageToken.trim(),
    });
  };

  return (
    <div className="page-fade space-y-5">
      <Toast msg={toast} />
      <PageHead title="Integrations" subtitle="Connect Instagram, Facebook, and WhatsApp for catalog publishing and chat." />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Glass className={`p-6 space-y-4 ${meta.status === "connected" ? "border-[rgba(16,185,129,0.3)]" : ""}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-elevated border border-border flex items-center justify-center text-ink-text font-semibold text-sm">IG</div>
              <div>
                <h3 className="text-sm font-semibold text-ink-text">Instagram &amp; Facebook auto-publisher</h3>
                <p className={`text-xs font-medium mt-0.5 ${meta.status === "connected" ? "text-status-ok" : meta.status === "error" ? "text-status-danger" : "text-status-warn"}`}>
                  {meta.status === "connected" ? `Connected: ${meta.connectedPageName || "Meta account"}` : meta.status === "error" ? "Connection error" : "Not connected"}
                </p>
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-elevated border border-border text-ink-secondary">Graph API</span>
          </div>

          <form onSubmit={handleSaveMeta} className="space-y-3 text-xs">
            {meta.status === "error" && !metaError && (
              <div className="px-3 py-2.5 rounded-lg ab-status-warn font-medium leading-relaxed">
                Meta Access Token expired or invalid. Short-lived Graph API Explorer tokens expire after ~1 hour — paste a fresh token and click Save &amp; connect Meta.
              </div>
            )}
            {metaError && (
              <div className="px-3 py-2 rounded-lg ab-status-danger font-medium">
                {metaError}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">Facebook Page ID *</label>
              <input
                value={fbPageId}
                onChange={(e) => setFbPageId(e.target.value)}
                placeholder="e.g. 123456789012345"
                className="w-full rounded-lg bg-canvas border border-border px-3.5 py-2.5 text-ink-text font-mono tabular placeholder-ink-muted focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">Instagram Business Account ID *</label>
              <input
                value={igAccountId}
                onChange={(e) => setIgAccountId(e.target.value)}
                placeholder="e.g. 17841400000000000"
                className="w-full rounded-lg bg-canvas border border-border px-3.5 py-2.5 text-ink-text font-mono tabular placeholder-ink-muted focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">Page Access Token *</label>
              <input
                type="password"
                value={pageToken}
                onChange={(e) => setPageToken(e.target.value)}
                placeholder={meta.hasToken ? "Token saved (paste new token to update)" : "Paste Meta Page Access Token"}
                className="w-full rounded-lg bg-canvas border border-border px-3.5 py-2.5 text-ink-text font-mono placeholder-ink-muted focus:outline-none focus:border-accent"
              />
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="submit"
                disabled={saveMetaMutation.isPending}
                className="px-4 py-2.5 rounded-lg ab-btn-primary font-semibold text-xs disabled:opacity-50"
              >
                {saveMetaMutation.isPending ? "Connecting…" : "Save & connect Meta"}
              </button>
              {meta.hasToken && (
                <button
                  type="button"
                  disabled={testMetaMutation.isPending}
                  onClick={() => testMetaMutation.mutate()}
                  className="px-4 py-2.5 rounded-lg ab-btn-secondary font-medium text-xs disabled:opacity-50 transition-colors"
                >
                  {testMetaMutation.isPending ? "Testing…" : "Test connection"}
                </button>
              )}
            </div>
          </form>

          {storyLogs.length > 0 && (
            <div className="pt-3 border-t border-border space-y-2">
              <p className="text-xs font-medium text-ink-secondary">Recent story activity</p>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {storyLogs.map((log) => (
                  <div key={log._id} className="px-3 py-2 rounded-lg bg-elevated/50 border border-border flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="text-ink-text font-medium truncate">{log.productName || "Product"}</p>
                      <p className="text-ink-muted truncate">{log.message}</p>
                    </div>
                    <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-medium ${
                      log.status === "success"
                        ? "ab-status-ok"
                        : log.status === "partial"
                        ? "ab-status-warn"
                        : "ab-status-danger"
                    }`}>
                      {log.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Glass>

        <Glass className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg ab-status-ok flex items-center justify-center font-semibold text-sm">WA</div>
              <div>
                <h3 className="text-sm font-semibold text-ink-text">WhatsApp business messaging</h3>
                <p className="text-xs text-status-ok font-medium mt-0.5">Active</p>
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium ab-status-ok">Connected</span>
          </div>
          <p className="text-xs text-ink-secondary leading-relaxed">
            Customer enquiries route to your official shop WhatsApp number and pre-filled <code className="text-accent-text font-mono">wa.me/91…</code> storefront fallback links.
          </p>
          <div className="text-xs">
            <label className="block text-xs font-medium text-ink-secondary mb-1">Primary shop WhatsApp number (+91)</label>
            <input value={wa} onChange={(e) => setWa(e.target.value)} placeholder="+91 98765 43210"
              className="w-full rounded-lg bg-canvas border border-border px-3.5 py-2.5 text-ink-text font-mono tabular placeholder-ink-muted focus:outline-none focus:border-accent" />
          </div>
          <button onClick={() => waMutation.mutate(wa)} disabled={waMutation.isPending}
            className="px-4 py-2.5 rounded-lg ab-btn-primary font-semibold text-xs disabled:opacity-50">
            Save WhatsApp settings
          </button>
        </Glass>
      </div>
    </div>
  );
};

// ---------- 7. Team ----------
export const ModelTeamPage = () => {
  const [toast, showToast] = useToast();
  const queryClient = useQueryClient();
  const { currentWorkspace, user } = useAuthStore();
  const { globalSearch } = useUIStore();
  const wsId = currentWorkspace?._id;
  const orgSlug = currentWorkspace?.slug || wsId;
  const inviteUrl = `${window.location.origin}/join/${orgSlug}`;
  const [copied, setCopied] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [qrSalt, setQrSalt] = useState("");

  React.useEffect(() => {
    if (!qrOpen) return;
    QRCode.toDataURL(`${inviteUrl}${qrSalt ? `?v=${qrSalt}` : ""}`, {
      width: 360,
      margin: 2,
      color: { dark: "#0a0f1d", light: "#ffffff" },
    }).then(setQrDataUrl).catch(() => { });
  }, [qrOpen, inviteUrl, qrSalt]);

  const downloadQr = () => {
    if (!qrDataUrl) return;
    const a = document.createElement("a");
    a.href = qrDataUrl;
    a.download = `${orgSlug || "team"}-employee-joining-qr.png`;
    a.click();
    showToast("QR code downloaded");
  };
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteMode, setInviteMode] = useState("whatsapp");
  const [inviteTarget, setInviteTarget] = useState("");
  const invitationMessage =
    `You are invited to join ${currentWorkspace?.name || "our organization"} on AutoBiz. ` +
    `Complete your staff registration here: ${inviteUrl}`;

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
    } catch {
      const input = document.createElement("textarea");
      input.value = inviteUrl;
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      document.body.removeChild(input);
    }
    setCopied(true);
    showToast("Copied!");
    setTimeout(() => setCopied(false), 2500);
  };

  const sendInvite = () => {
    const value = inviteTarget.trim();
    if (!value) { showToast("Enter a mobile number or email address"); return; }
    if (inviteMode === "whatsapp") {
      const digits = value.replace(/\D/g, "").replace(/^0+/, "");
      const full = digits.length === 10 ? `91${digits}` : digits;
      window.open(`https://wa.me/${full}?text=${encodeURIComponent(invitationMessage)}`, "_blank", "noopener");
      showToast("WhatsApp invite link opened");
    } else {
      window.location.href =
        `mailto:${value}?subject=${encodeURIComponent("Join our team on AutoBiz")}` +
        `&body=${encodeURIComponent(invitationMessage)}`;
      showToast("Email draft opened with invite link");
    }
    setInviteOpen(false);
    setInviteTarget("");
  };
  const { data: membersRes } = useQuery({ queryKey: ["md-members", wsId], queryFn: () => api.get(`/team`), enabled: !!wsId });
  const { data: reqsRes } = useQuery({ queryKey: ["md-joinreq", wsId], queryFn: () => api.get(`/workspaces/${wsId}/join-requests`), enabled: !!wsId });
  const members = membersRes?.data?.members || membersRes?.members || [];
  const allRequests = reqsRes?.data?.requests || reqsRes?.requests || reqsRes?.data?.joinRequests || [];
  const requests = allRequests.filter((r) => String(r.status || "").toLowerCase() === "pending");
  const [memberTab, setMemberTab] = useState("active");
  const [deactivateTarget, setDeactivateTarget] = useState(null);
  const [unassignChecked, setUnassignChecked] = useState(true);
  const [reactivateTarget, setReactivateTarget] = useState(null);
  const [reactivateDept, setReactivateDept] = useState("Sales");

  const refreshTeam = () => {
    queryClient.invalidateQueries({ queryKey: ["md-members", wsId] });
    queryClient.invalidateQueries({ queryKey: ["md-joinreq", wsId] });
  };
  const act = useMutation({
    mutationFn: ({ id, action }) => api.post(`/workspaces/${wsId}/join-requests/${id}/${action}`),
    onSuccess: (_r, vars) => { refreshTeam(); showToast(vars.action === "approve" ? "Join request approved — employee can now log in" : "Join request rejected"); },
    onError: (e) => showToast(e?.response?.data?.message || "Action failed"),
  });
  const deactivateMutation = useMutation({
    mutationFn: ({ id, unassign }) => api.patch(`/team/${id}/deactivate`, { unassign }),
    onSuccess: (res) => { refreshTeam(); setDeactivateTarget(null); showToast(`Access revoked — ${res?.data?.data?.unassignedEnquiries || 0} enquiries unassigned`); },
    onError: (e) => showToast(e?.response?.data?.message || "Failed to revoke access"),
  });
  const reactivateMutation = useMutation({
    mutationFn: ({ id, department }) => api.patch(`/team/${id}/reactivate`, { department }),
    onSuccess: () => { refreshTeam(); setReactivateTarget(null); showToast("Employee reactivated — access restored"); },
    onError: (e) => showToast(e?.response?.data?.message || "Failed to reactivate"),
  });

  const activeMembers = members.filter((m) => String(m.status || m.membershipStatus || "active").toLowerCase() === "active");
  const inactiveMembers = members.filter((m) => String(m.status || m.membershipStatus || "").toLowerCase() === "inactive" || String(m.membershipStatus || "").toLowerCase() === "revoked");
  const teamQuery = globalSearch.trim().toLowerCase();
  const matchesTeamQuery = (m) => !teamQuery || [m.name, m.email, m.phone, m.department, m.role].some((v) => String(v || "").toLowerCase().includes(teamQuery));
  const visibleMembers = (memberTab === "active" ? activeMembers : inactiveMembers).filter(matchesTeamQuery);
  const visibleRequests = requests.filter((r) => !teamQuery || [r.name, r.email, r.phone, r.requestedCategory].some((v) => String(v || "").toLowerCase().includes(teamQuery)));

  return (
    <div className="page-fade space-y-5">
      <Toast msg={toast} />
      <PageHead title="Team management" subtitle="Approve staff join requests and manage department roles."
        actions={
          <>
            <button onClick={() => setQrOpen(true)} className="px-3.5 py-2 rounded-lg ab-btn-secondary text-xs font-medium flex items-center gap-1.5 transition-colors"><QrCode className="w-3.5 h-3.5 text-ink-secondary" strokeWidth={1.5} /> Join QR</button>
            <button onClick={() => setInviteOpen(true)} className="px-3.5 py-2 rounded-lg ab-btn-primary text-xs font-semibold">+ Invite member</button>
            <button onClick={copyInvite} className={`px-3.5 py-2 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors ${copied ? "ab-status-ok" : "ab-btn-secondary"}`}>
              {copied ? <><Check className="w-3.5 h-3.5 text-status-ok" strokeWidth={1.5} /> Copied</> : <><Copy className="w-3.5 h-3.5 text-ink-secondary" strokeWidth={1.5} /> Copy invite link</>}
            </button>
          </>
        } />
      {inviteOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setInviteOpen(false)}>
          <div className="ab-card w-full max-w-md p-6 space-y-4 page-fade" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-ink-text">Invite team member</h3>
              <button onClick={() => setInviteOpen(false)} className="text-ink-secondary hover:text-ink-text"><X className="w-4 h-4" strokeWidth={1.5} /></button>
            </div>
            <p className="text-xs text-ink-secondary leading-relaxed">Share this invite link with your staff: <code className="text-accent-text font-mono break-all">{inviteUrl}</code></p>
            <div className="flex items-center gap-1 bg-elevated p-1 rounded-lg border border-border text-xs font-medium">
              <button onClick={() => setInviteMode("whatsapp")} className={`flex-1 py-1.5 rounded-md ${inviteMode === "whatsapp" ? "bg-surface text-accent-text shadow-2xs font-semibold" : "text-ink-secondary"}`}>WhatsApp</button>
              <button onClick={() => setInviteMode("email")} className={`flex-1 py-1.5 rounded-md ${inviteMode === "email" ? "bg-surface text-ink-text shadow-2xs font-semibold" : "text-ink-secondary"}`}>Email</button>
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">{inviteMode === "whatsapp" ? "Mobile number (with country code)" : "Email address"}</label>
              <input value={inviteTarget} onChange={(e) => setInviteTarget(e.target.value)}
                placeholder={inviteMode === "whatsapp" ? "+91 98765 43210" : "staff@example.com"}
                className="w-full px-3.5 py-2.5 bg-canvas border border-border rounded-lg text-sm text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent" />
            </div>
            <button onClick={sendInvite} className="w-full py-2.5 rounded-lg ab-btn-primary font-semibold text-sm">
              {inviteMode === "whatsapp" ? "Send on WhatsApp" : "Send via email"}
            </button>
          </div>
        </div>
      )}
      {qrOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setQrOpen(false)}>
          <div className="ab-card w-full max-w-sm p-6 space-y-4 page-fade" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-ink-text">Employee joining QR</h3>
              <button onClick={() => setQrOpen(false)} className="text-ink-secondary hover:text-ink-text"><X className="w-4 h-4" strokeWidth={1.5} /></button>
            </div>
            <p className="text-xs text-ink-secondary">Share this QR code with your team members to join {currentWorkspace?.name || "your workspace"}.</p>
            <div className="flex flex-col items-center p-5 bg-white rounded-xl border border-border">
              <div className="relative">
                {qrDataUrl ? <img src={qrDataUrl} alt="Employee Joining QR" className="w-52 h-52 object-contain" /> : <Loader2 className="w-52 h-52 animate-spin text-ink-muted" />}
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 bg-white rounded-lg shadow border border-border flex items-center justify-center p-1 pointer-events-none">
                  <BrandLogo size="xs" showText={false} to={null} glow={false} />
                </div>
              </div>
              <span className="text-xs font-semibold text-slate-900 mt-3">{currentWorkspace?.name}</span>
              <p className="text-[11px] text-slate-500">Scan with mobile camera to join</p>
            </div>
            <div className="flex items-center gap-2">
              <input readOnly value={inviteUrl} className="flex-1 min-w-0 px-3 py-2 text-[11px] bg-canvas border border-border rounded-lg text-ink-secondary font-mono select-all focus:outline-none" />
              <button onClick={copyInvite} className="px-3 py-2 text-xs font-semibold rounded-lg ab-btn-primary shrink-0">{copied ? "Copied" : "Copy"}</button>
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-border">
              <button onClick={() => setQrSalt(Date.now().toString(36))} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg ab-btn-secondary text-xs font-medium"><RotateCw className="w-3.5 h-3.5" strokeWidth={1.5} /> Regenerate</button>
              <button onClick={downloadQr} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg ab-btn-primary text-xs font-semibold"><Download className="w-3.5 h-3.5" strokeWidth={1.5} /> Download QR</button>
            </div>
          </div>
        </div>
      )}
      <Glass className="p-5">
        <h3 className="text-xs font-medium text-status-warn mb-3">Pending join requests ({requests.length})</h3>
        {requests.length === 0 && <p className="text-xs text-ink-muted py-3">No pending requests.</p>}
        {visibleRequests.map((r) => (
          <div key={r._id} className="flex flex-wrap items-center justify-between gap-4 p-3.5 rounded-xl bg-elevated/50 border border-[rgba(245,158,11,0.3)] mb-2.5">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full ab-brand-grad flex items-center justify-center font-semibold text-white text-xs">{(r.name || "?")[0]}</div>
              <div><p className="text-sm font-medium text-ink-text">{r.name}</p><p className="text-xs text-ink-secondary font-mono tabular">{r.email} · {r.phone || "—"}</p></div>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => act.mutate({ id: r._id, action: "approve" })} className="px-3.5 py-1.5 rounded-lg ab-btn-primary font-semibold text-xs">Approve</button>
              <button onClick={() => act.mutate({ id: r._id, action: "reject" })} className="px-3.5 py-1.5 rounded-lg ab-status-danger font-medium text-xs hover:opacity-85">Reject</button>
            </div>
          </div>
        ))}
      </Glass>
      <Glass className="p-5 overflow-x-auto">
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <h3 className="text-sm font-semibold text-ink-text">Team members</h3>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium text-ink-secondary bg-elevated border border-border">Owner: {user?.name || "You"}</span>
          <div className="flex items-center gap-1 ml-auto bg-elevated p-1 rounded-lg border border-border text-xs font-medium">
            <button onClick={() => setMemberTab("active")} className={`px-3 py-1 rounded-md font-mono tabular ${memberTab === "active" ? "bg-surface text-ink-text font-semibold shadow-2xs" : "text-ink-secondary"}`}>Active ({activeMembers.length})</button>
            <button onClick={() => setMemberTab("deactivated")} className={`px-3 py-1 rounded-md font-mono tabular ${memberTab === "deactivated" ? "bg-surface text-status-warn font-semibold shadow-2xs" : "text-ink-secondary"}`}>Deactivated ({inactiveMembers.length})</button>
          </div>
        </div>
        <table className="w-full text-left text-xs">
          <thead><tr className="text-ink-muted border-b border-border bg-elevated"><th className="py-2.5 px-3 font-medium">Employee</th><th className="py-2.5 px-3 font-medium">Department</th><th className="py-2.5 px-3 font-medium">Role</th><th className="py-2.5 px-3 font-medium">Status</th><th className="py-2.5 px-3 font-medium">Actions</th></tr></thead>
          <tbody className="divide-y divide-border">
            {visibleMembers.map((m) => {
              const displayName = m.name || m.user?.name || m.userId?.name || "Team member";
              const initials = displayName.split(" ").map((x) => x[0]).join("").slice(0, 2).toUpperCase();
              const contact = m.email || m.phone || m.user?.email || "";
              const isInactive = memberTab === "deactivated";
              return (
                <tr key={m._id} className="hover:bg-elevated/40 transition-colors">
                  <td className="py-3.5 px-3">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-full ab-brand-grad flex items-center justify-center text-[11px] font-semibold text-white shrink-0">{initials}</span>
                      <div className="min-w-0">
                        <div className="font-medium text-ink-text truncate">{displayName}</div>
                        <div className="text-xs text-ink-muted truncate">{contact}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-3 text-ink-secondary">{m.department || m.category || "General"}</td>
                  <td className="py-3.5 px-3 text-ink-text font-medium">{m.role === "manager" ? "Manager" : "Employee"}</td>
                  <td className="py-3.5 px-3">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium ${isInactive ? "ab-status-danger" : "ab-status-ok"}`}>{isInactive ? "Inactive" : "Active"}</span>
                  </td>
                  <td className="py-3.5 px-3">
                    {isInactive ? (
                      <button onClick={() => { setReactivateTarget(m); setReactivateDept(m.department || "Sales"); }} className="px-3 py-1.5 rounded-lg ab-status-ok font-medium hover:opacity-85">Reactivate</button>
                    ) : (
                      <button onClick={() => setDeactivateTarget(m)} className="px-3 py-1.5 rounded-lg ab-status-danger font-medium hover:opacity-85">Revoke access</button>
                    )}
                  </td>
                </tr>
              );
            })}
            {visibleMembers.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-ink-muted">No {memberTab} members.</td></tr>}
          </tbody>
        </table>
      </Glass>

      {deactivateTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setDeactivateTarget(null)}>
          <div className="ab-card w-full max-w-md p-6 space-y-4 page-fade" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-semibold text-ink-text">Revoke access for {deactivateTarget.name}?</h3>
            <p className="text-xs text-ink-secondary leading-relaxed">They will immediately lose dashboard access and stop receiving new leads. Past enquiry and task history is preserved.</p>
            <label className="flex items-center gap-2.5 p-3 rounded-lg bg-elevated/50 border border-border cursor-pointer">
              <input type="checkbox" checked={unassignChecked} onChange={(e) => setUnassignChecked(e.target.checked)} className="w-4 h-4 rounded accent-[var(--acc)]" />
              <span className="text-xs font-medium text-ink-text">Move their pending enquiries back to Unassigned</span>
            </label>
            <div className="flex items-center gap-2 pt-1">
              <button onClick={() => setDeactivateTarget(null)} className="flex-1 py-2.5 rounded-lg ab-btn-secondary font-medium text-sm">Cancel</button>
              <button onClick={() => deactivateMutation.mutate({ id: deactivateTarget._id, unassign: unassignChecked })} disabled={deactivateMutation.isPending} className="flex-1 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold text-sm disabled:opacity-50">Revoke access</button>
            </div>
          </div>
        </div>
      )}

      {reactivateTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setReactivateTarget(null)}>
          <div className="ab-card w-full max-w-md p-6 space-y-4 page-fade" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-semibold text-ink-text">Reactivate {reactivateTarget.name}</h3>
            <p className="text-xs text-ink-secondary">Confirm their department — access restores immediately with existing credentials.</p>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">Department</label>
              <select value={reactivateDept} onChange={(e) => setReactivateDept(e.target.value)} className="w-full px-3.5 py-2.5 bg-canvas border border-border rounded-lg text-sm text-ink-text focus:outline-none focus:border-accent">
                {["Sales", "Support", "Delivery", "General"].map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button onClick={() => setReactivateTarget(null)} className="flex-1 py-2.5 rounded-lg ab-btn-secondary font-medium text-sm">Cancel</button>
              <button onClick={() => reactivateMutation.mutate({ id: reactivateTarget._id, department: reactivateDept })} disabled={reactivateMutation.isPending} className="flex-1 py-2.5 rounded-lg ab-btn-primary font-semibold text-sm disabled:opacity-50">Confirm</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ---------- 8. Settings ----------
export const ModelSettingsPage = () => {
  const [toast, showToast] = useToast();
  const queryClient = useQueryClient();
  const { user, currentWorkspace, workspace, workspaces } = useAuthStore();
  const activeWs = currentWorkspace || workspace;
  const wsId = activeWs?._id || activeWs?.id;
  const [name, setName] = useState(activeWs?.name || "");
  const [wa, setWa] = useState(activeWs?.storeSettings?.whatsappNumber || "");
  const { data: orgRes } = useQuery({
    queryKey: ["md-settings-org", wsId],
    queryFn: () => (wsId ? productsApi.getWorkspace(wsId) : api.get("/organization/me")),
    enabled: Boolean(user),
  });
  const orgFromApi = orgRes?.data?.workspace || orgRes?.workspace || orgRes?.data?.workspaces?.[0] || null;
  const orgSlug = orgFromApi?.slug || activeWs?.slug || user?.organization?.slug || workspaces?.[0]?.slug || "";
  const storeUrl = orgSlug ? `${window.location.origin}/store/${orgSlug}` : "";

  const save = useMutation({
    mutationFn: () => api.patch(`/workspaces/${wsId}`, { name, storeSettings: { whatsappNumber: wa } }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["md-settings"] }); showToast("Business profile updated"); },
    onError: (e) => showToast(e?.response?.data?.message || "Failed to save"),
  });
  const copy = async () => {
    if (!storeUrl) { showToast("Store link not ready yet"); return; }
    await copyToClipboard(storeUrl);
    showToast("Storefront URL copied");
  };
  const qr = async () => {
    if (!storeUrl) { showToast("Store link not ready yet"); return; }
    const url = await QRCode.toDataURL(storeUrl, { width: 480, margin: 2 });
    const a = document.createElement("a"); a.href = url; a.download = `${orgSlug || "store"}-qr.png`; a.click(); showToast("High-res QR downloaded");
  };

  return (
    <div className="page-fade space-y-5">
      <Toast msg={toast} />
      <PageHead title="Business settings" subtitle="Manage your organization profile, public catalog URL, and QR code." />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Glass className="p-6 space-y-4">
          <h3 className="text-sm font-semibold text-ink-text">Organization profile</h3>
          <div className="space-y-3 text-xs">
            <div><label className="block text-xs font-medium text-ink-secondary mb-1">Business name</label><input value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg bg-canvas border border-border px-3.5 py-2.5 text-ink-text font-medium focus:outline-none focus:border-accent" /></div>
            <div><label className="block text-xs font-medium text-ink-secondary mb-1">Business WhatsApp number</label><input value={wa} onChange={(e) => setWa(e.target.value)} placeholder="+91 98765 43210" className="w-full rounded-lg bg-canvas border border-border px-3.5 py-2.5 text-ink-text font-mono tabular focus:outline-none focus:border-accent" /></div>
          </div>
          <button onClick={() => save.mutate()} disabled={save.isPending} className="px-4 py-2.5 rounded-lg ab-btn-primary font-semibold text-xs disabled:opacity-50">Save changes</button>
        </Glass>
        <Glass className="p-6 space-y-4">
          <h3 className="text-sm font-semibold text-ink-text">Public digital storefront</h3>
          <p className="text-xs text-ink-secondary">Share this link in your Instagram bio or print the QR for your shop counter.</p>
          <div className="p-3.5 rounded-lg bg-elevated/50 border border-border flex items-center justify-between gap-2">
            <code className="text-xs font-mono text-accent-text truncate">{storeUrl}</code>
            <button onClick={copy} className="px-3 py-1.5 rounded-md ab-btn-secondary text-xs font-medium shrink-0">Copy</button>
          </div>
          <div className="p-4 rounded-lg bg-elevated/50 border border-border flex items-center justify-between gap-3">
            <div><p className="text-sm font-medium text-ink-text">Counter QR standee</p><p className="text-xs text-ink-secondary mt-0.5">Customers scan to browse and send WhatsApp enquiries.</p></div>
            <button onClick={qr} className="px-3.5 py-2 rounded-lg ab-btn-primary font-semibold text-xs shrink-0">Download QR</button>
          </div>
        </Glass>
      </div>
    </div>
  );
};
