import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import api from "../../lib/axios.js";
import {
  ChevronDown,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";

export const AnalyticsPage = () => {
  const [timeRange, setTimeRange] = useState("Last 30 days");

  const { data } = useQuery({
    queryKey: ["analytics"],
    queryFn: () => api.get("/analytics"),
  });

  const analytics = data?.data?.analytics || data?.analytics || {};
  const summary = analytics.summary || {};
  const totalEnquiries = summary.pendingEnquiries ?? 0;
  const totalAutomated = summary.totalExecutions ?? 0;
  const pendingTasks = summary.activeTasks ?? 0;
  const successRate = summary.successRate ?? (totalAutomated > 0 ? "98%" : "0%");

  const categories = analytics.categories || [
    { name: "Sales", percentage: 42 },
    { name: "Support", percentage: 32 },
    { name: "Delivery", percentage: 18 },
    { name: "Others", percentage: 8 },
  ];

  const kpis = [
    {
      label: "Total Enquiries",
      value: totalEnquiries,
      change: totalEnquiries > 0 ? "live updates" : "0 new",
      isPositive: true,
      color: "text-blue-400 bg-blue-500/10 border-blue-500/20",
    },
    {
      label: "Automated",
      value: totalAutomated,
      change: totalAutomated > 0 ? "executions" : "0 runs",
      isPositive: true,
      color: "ab-status-ok",
    },
    {
      label: "Pending Tasks",
      value: pendingTasks,
      change: pendingTasks > 0 ? "assigned" : "clean queue",
      isPositive: pendingTasks === 0,
      color: "text-amber-400 bg-amber-500/10 border-amber-500/20",
    },
    {
      label: "Success Rate",
      value: successRate,
      change: totalAutomated > 0 ? "reliable" : "no data",
      isPositive: true,
      color: "text-indigo-400 bg-indigo-500/10 border-indigo-500/20",
    },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-ink-text tracking-tight">
            Analytics
          </h1>
          <p className="text-xs text-ink-secondary mt-1 font-medium">
            Insights and performance metrics from your active automations.
          </p>
        </div>

        {/* Time range dropdown */}
        <div className="relative">
          <button className="flex items-center gap-2 px-3.5 py-2 rounded-xl ab-btn-secondary text-xs font-semibold transition-colors shadow-2xs">
            <span>{timeRange}</span>
            <ChevronDown className="w-3.5 h-3.5 text-ink-secondary" />
          </button>
        </div>
      </div>

      {/* 4 Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {kpis.map((kpi, idx) => {
          const isLead = idx === 0;
          return (
            <div
              key={idx}
              className={
                isLead
                  ? "p-5 ab-kpi-lead flex flex-col justify-between"
                  : "p-5 ab-card ab-card-hover flex flex-col justify-between"
              }
            >
              <span className={`text-xs font-semibold ${isLead ? "text-white/90" : "text-ink-secondary"}`}>
                {kpi.label}
              </span>

              <div className="mt-3">
                <div className={`text-3xl font-extrabold tracking-tight ${isLead ? "text-white" : "text-ink-text"}`}>
                  {kpi.value}
                </div>

                <div className={`flex items-center gap-1.5 mt-2 pt-2 text-xs font-semibold ${isLead ? "border-t border-white/25" : ""}`}>
                  {kpi.isPositive ? (
                    <span className={`inline-flex items-center gap-0.5 ${isLead ? "text-white" : "text-status-ok"}`}>
                      <ArrowUpRight className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>{kpi.change}</span>
                    </span>
                  ) : (
                    <span className={`inline-flex items-center gap-0.5 ${isLead ? "text-white" : "text-status-danger"}`}>
                      <ArrowDownRight className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>{kpi.change}</span>
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Visual Charts: Enquiries Over Time + Category Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Enquiries Over Time (8 cols) */}
        <div className="lg:col-span-8 ab-card p-6 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h3 className="text-base font-bold text-ink-text">
                Enquiries Over Time
              </h3>
              <p className="text-xs text-ink-secondary mt-0.5">
                Total throughput versus automated resolution
              </p>
            </div>

            <div className="flex items-center gap-4 text-xs font-medium">
              <div className="flex items-center gap-1.5 text-ink-secondary">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: "var(--acc)" }} />
                <span>Total</span>
              </div>
              <div className="flex items-center gap-1.5 text-ink-secondary">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: "var(--c2)" }} />
                <span>Automated</span>
              </div>
              <div className="flex items-center gap-1.5 text-ink-secondary">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: "var(--c3)" }} />
                <span>Manual</span>
              </div>
            </div>
          </div>

          {/* Smooth SVG Area Line Chart */}
          <div className="h-64 relative flex flex-col justify-end">
            <svg
              className="w-full h-48 overflow-visible"
              viewBox="0 0 500 150"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id="totalGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--g1)" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="var(--g2)" stopOpacity="0.0" />
                </linearGradient>
                <linearGradient id="autoGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--c2)" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="var(--c2)" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Grid Lines */}
              <line x1="0" y1="30" x2="500" y2="30" stroke="var(--border)" strokeDasharray="3 3" />
              <line x1="0" y1="75" x2="500" y2="75" stroke="var(--border)" strokeDasharray="3 3" />
              <line x1="0" y1="120" x2="500" y2="120" stroke="var(--border)" strokeDasharray="3 3" />

              {/* Total Area */}
              <path
                d="M 0 130 Q 80 110, 125 70 T 250 85 T 375 40 T 500 70 L 500 150 L 0 150 Z"
                fill="url(#totalGrad)"
              />
              <path
                d="M 0 130 Q 80 110, 125 70 T 250 85 T 375 40 T 500 70"
                fill="none"
                stroke="var(--acc)"
                strokeWidth="3"
                strokeLinecap="round"
              />

              {/* Automated Area */}
              <path
                d="M 0 140 Q 80 120, 125 90 T 250 105 T 375 60 T 500 85 L 500 150 L 0 150 Z"
                fill="url(#autoGrad)"
              />
              <path
                d="M 0 140 Q 80 120, 125 90 T 250 105 T 375 60 T 500 85"
                fill="none"
                stroke="var(--c2)"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>

            {/* X-Axis labels */}
            <div className="flex justify-between text-[11px] font-semibold text-ink-muted pt-3 border-t border-border mt-2">
              <span>Oct 1</span>
              <span>Oct 7</span>
              <span>Oct 14</span>
              <span>Oct 21</span>
              <span>Oct 28</span>
            </div>
          </div>
        </div>

        {/* Right: Category Distribution Donut (4 cols) */}
        <div className="lg:col-span-4 ab-card p-6 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-bold text-ink-text">
              Category Distribution
            </h3>
            <p className="text-xs text-ink-secondary mt-0.5">
              Enquiry breakdown by department
            </p>
          </div>

          {/* Donut graphic */}
          <div className="my-6 relative flex items-center justify-center">
            <svg className="w-48 h-48 transform -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r="38"
                fill="transparent"
                stroke="var(--elev)"
                strokeWidth="12"
              />
              {/* Sales: 42% */}
              <circle
                cx="50"
                cy="50"
                r="38"
                fill="transparent"
                stroke="var(--acc)"
                strokeWidth="12"
                strokeDasharray="238.76"
                strokeDashoffset="138.48"
                strokeLinecap="round"
              />
              {/* Support: 32% */}
              <circle
                cx="50"
                cy="50"
                r="38"
                fill="transparent"
                stroke="var(--c3)"
                strokeWidth="12"
                strokeDasharray="238.76"
                strokeDashoffset="162.35"
                className="transform rotate-150 origin-center"
                strokeLinecap="round"
              />
              {/* Delivery: 18% */}
              <circle
                cx="50"
                cy="50"
                r="38"
                fill="transparent"
                stroke="var(--c2)"
                strokeWidth="12"
                strokeDasharray="238.76"
                strokeDashoffset="195.78"
                className="transform rotate-265 origin-center"
                strokeLinecap="round"
              />
              {/* Others: 8% */}
              <circle
                cx="50"
                cy="50"
                r="38"
                fill="transparent"
                stroke="var(--warn-t)"
                strokeWidth="12"
                strokeDasharray="238.76"
                strokeDashoffset="219.65"
                className="transform rotate-330 origin-center"
                strokeLinecap="round"
              />
            </svg>

            {/* Center value dynamic total */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-2xl font-extrabold text-ink-text leading-none">
                {totalEnquiries}
              </span>
              <span className="text-[10px] font-semibold text-ink-muted mt-1 uppercase tracking-wider">
                Total
              </span>
            </div>
          </div>

          {/* Category details list */}
          <div className="grid grid-cols-2 gap-2 text-xs pt-3 border-t border-border">
            {categories.map((cat, idx) => {
              const dotColor =
                cat.name === "Sales"
                  ? "var(--acc)"
                  : cat.name === "Delivery"
                  ? "var(--c2)"
                  : cat.name === "Support"
                  ? "var(--c3)"
                  : "var(--warn-t)";
              return (
                <div key={idx} className="flex items-center justify-between p-1 rounded-lg">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: dotColor }} />
                    <span className="text-ink-secondary font-medium">{cat.name}</span>
                  </div>
                  <span className="font-bold text-ink-text">{cat.percentage}%</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
