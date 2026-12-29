import React, { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import api from "../../lib/axios.js";
import {
  ChevronDown,
  Download,
  RotateCw,
  X,
  Layers,
} from "lucide-react";

export const ExecutionsPage = () => {
  const [searchParams] = useSearchParams();
  const urlStatus = searchParams.get("status");
  const initialStatus = urlStatus
    ? urlStatus.charAt(0).toUpperCase() + urlStatus.slice(1).toLowerCase()
    : "All";
  const [workflowFilter, setWorkflowFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [dateFilter, setDateFilter] = useState("Last 7 days");
  const [selectedRun, setSelectedRun] = useState(null);

  const { data, refetch, isFetching } = useQuery({
    queryKey: ["executions"],
    queryFn: () => api.get("/executions"),
  });

  const dbExecutions = data?.data?.executions || [];

  const executionRuns = dbExecutions.map((e, idx) => ({
    id: e._id || e.id || `run_${idx}`,
    workflow: e.workflowName || e.name || "Customer Support Automation",
    status: e.status === "completed" ? "Success" : e.status === "failed" ? "Failed" : "Running",
    duration: e.durationMs ? `${(e.durationMs / 1000).toFixed(1)}s` : "0.8s",
    startedAt: e.createdAt
      ? new Date(e.createdAt).toLocaleString([], {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "Just now",
    steps: e.steps || [
      { name: "Trigger Ingestion", status: "success", time: "180ms" },
      {
        name: "Pipeline Execution Node",
        status: e.status === "failed" ? "failed" : "success",
        time: e.durationMs ? `${e.durationMs}ms` : "620ms",
      },
    ],
  }));

  const filteredRuns = executionRuns.filter((r) => {
    if (workflowFilter !== "All" && r.workflow !== workflowFilter) return false;
    if (statusFilter !== "All" && r.status !== statusFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-ink-text tracking-tight">
            Execution History
          </h1>
          <p className="text-xs text-ink-secondary mt-1 font-medium">
            Track your workflow runs and inspect detailed execution traces.
          </p>
        </div>

        <button
          onClick={() => refetch()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ab-btn-secondary text-xs font-semibold transition-colors shadow-2xs self-start sm:self-auto"
        >
          <RotateCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Filter Dropdowns Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* Workflows dropdown */}
          <div className="relative">
            <select
              value={workflowFilter}
              onChange={(e) => setWorkflowFilter(e.target.value)}
              className="appearance-none pl-3.5 pr-8 py-2 bg-surface border border-border rounded-xl text-xs font-semibold text-ink-text focus:outline-none focus:border-accent shadow-2xs cursor-pointer"
            >
              <option value="All">All Workflows</option>
              <option value="Customer Support Automation">Customer Support Automation</option>
              <option value="Order Confirmation & Tracking">Order Confirmation & Tracking</option>
              <option value="Refund Request Handling">Refund Request Handling</option>
              <option value="Delivery Delay Alerts">Delivery Delay Alerts</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-ink-secondary absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Status dropdown */}
          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="appearance-none pl-3.5 pr-8 py-2 bg-surface border border-border rounded-xl text-xs font-semibold text-ink-text focus:outline-none focus:border-accent shadow-2xs cursor-pointer"
            >
              <option value="All">All Status</option>
              <option value="Success">Success</option>
              <option value="Failed">Failed</option>
              <option value="Running">Running</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-ink-secondary absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Date Range dropdown */}
          <div className="relative">
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="appearance-none pl-3.5 pr-8 py-2 bg-surface border border-border rounded-xl text-xs font-semibold text-ink-text focus:outline-none focus:border-accent shadow-2xs cursor-pointer"
            >
              <option value="Last 7 days">Last 7 days</option>
              <option value="Today">Today</option>
              <option value="Last 30 days">Last 30 days</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-ink-secondary absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        <button
          onClick={() => alert("Exporting execution logs CSV...")}
          className="p-2 ab-btn-secondary text-ink-secondary hover:text-ink-text rounded-xl shadow-2xs transition-colors"
          title="Export CSV"
        >
          <Download className="w-4 h-4" />
        </button>
      </div>

      {/* Table */}
      <div className="ab-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-elevated border-b border-border text-ink-secondary font-bold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3.5 px-6">Workflow</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Duration</th>
                <th className="py-3.5 px-4">Started At</th>
                <th className="py-3.5 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredRuns.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-14 text-center">
                    <div className="w-12 h-12 rounded-2xl bg-accentSoft border border-accentBorder text-accent-text flex items-center justify-center mx-auto mb-3">
                      <Layers className="w-6 h-6" />
                    </div>
                    <div className="text-sm font-bold text-ink-text">
                      No executions recorded yet
                    </div>
                    <p className="text-xs text-ink-secondary mt-1 max-w-sm mx-auto">
                      Run any workflow or trigger an inbound webhook to see execution traces and performance metrics.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredRuns.map((run) => (
                  <tr
                    key={run.id}
                    className="hover:bg-elevated/60 transition-colors group"
                  >
                    {/* Workflow Title */}
                    <td className="py-3.5 px-6 font-bold text-ink-text group-hover:text-accent-text transition-colors">
                      {run.workflow}
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-3 py-0.5 rounded-full text-xs font-bold ${
                          run.status === "Success"
                            ? "ab-status-ok"
                            : run.status === "Failed"
                            ? "ab-status-danger"
                            : "ab-status-info"
                        }`}
                      >
                        {run.status}
                      </span>
                    </td>

                    {/* Duration */}
                    <td className="py-3.5 px-4 font-mono font-medium text-ink-secondary">
                      {run.duration}
                    </td>

                    {/* Started At */}
                    <td className="py-3.5 px-4 text-ink-muted font-medium">
                      {run.startedAt}
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-6 text-right">
                      <button
                        onClick={() => setSelectedRun(run)}
                        className="font-bold text-accent-text hover:text-accent transition-colors"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Execution Trace Modal */}
      {selectedRun && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="ab-card max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-bold text-ink-text">
                  Execution Details
                </h3>
                <p className="text-xs text-ink-secondary mt-0.5">
                  Trace ID: {selectedRun.id}
                </p>
              </div>
              <button
                onClick={() => setSelectedRun(null)}
                className="p-1 rounded-lg text-ink-secondary hover:text-ink-text hover:bg-elevated"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 py-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-ink-secondary">Workflow:</span>
                <span className="font-bold text-ink-text">{selectedRun.workflow}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-ink-secondary">Total Duration:</span>
                <span className="font-mono text-ink-text">{selectedRun.duration}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-ink-secondary">Status:</span>
                <span className="font-bold text-status-ok">{selectedRun.status}</span>
              </div>
            </div>

            <div className="border-t border-border pt-3">
              <h4 className="text-xs font-bold text-ink-text mb-2">Step Traces</h4>
              <div className="space-y-2">
                {selectedRun.steps.map((st, i) => (
                  <div key={i} className="flex items-center justify-between p-2 rounded-xl bg-elevated border border-border text-xs">
                    <span className="text-ink-text">{st.name}</span>
                    <span className="font-mono text-ink-secondary">{st.time}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedRun(null)}
                className="px-4 py-2 ab-btn-primary rounded-xl text-xs font-semibold"
              >
                Close Trace
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
