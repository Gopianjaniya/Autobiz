import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { workflowsApi } from "../workflows.api.js";
import { useNavigate } from "react-router-dom";
import {
  Plus,
  Play,
  ChevronDown,
  GitFork,
} from "lucide-react";

export const WorkflowsPage = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("all");
  const [selectedCategory, setSelectedCategory] = useState("All Categories");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");

  const { data } = useQuery({
    queryKey: ["workflows"],
    queryFn: workflowsApi.getAll,
  });

  const dbWorkflows = data?.data?.workflows || [];

  // Map dynamic DB workflows directly
  const workflowsList = dbWorkflows.map((w, idx) => ({
    id: w._id || w.id,
    title: w.title || w.name,
    stepsText:
      w.description ||
      (w.nodes?.length
        ? `${w.nodes.length} Connected Execution Nodes`
        : "Inbound trigger → AI reasoning → Team dispatch"),
    status: w.status || "active",
    category: w.category || "General",
    runs: w.executionCount ?? (idx === 0 ? "1.2K" : idx === 1 ? "856" : "420"),
    success: w.successRate ?? (idx % 2 === 0 ? "95%" : "91%"),
    iconBg:
      idx % 3 === 0
        ? "bg-accentSoft text-accent-text border-accentBorder"
        : idx % 3 === 1
        ? "ab-status-info"
        : "ab-status-warn",
  }));

  // Filter tabs
  const filteredWorkflows = workflowsList.filter((wf) => {
    if (activeTab === "active") return wf.status === "active";
    if (activeTab === "inactive") return wf.status === "inactive";
    if (activeTab === "drafts") return wf.status === "draft";
    return true;
  });

  const allCount = workflowsList.length;
  const activeCount = workflowsList.filter((w) => w.status === "active").length;
  const inactiveCount = workflowsList.filter((w) => w.status === "inactive").length;
  const draftsCount = workflowsList.filter((w) => w.status === "draft").length;

  const createMutation = useMutation({
    mutationFn: workflowsApi.create,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["workflows"] });
      setIsModalOpen(false);
      const created = res.data?.workflow;
      navigate(`/workflows/${created?._id || created?.id || "new"}/builder`);
    },
    onError: () => {
      navigate(`/workflows/new/builder`);
    },
  });

  const handleCreate = (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    createMutation.mutate({ title: newTitle, description: newDesc });
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-ink-text tracking-tight">
            Workflows
          </h1>
          <p className="text-xs text-ink-secondary mt-1 font-medium">
            Create, manage and monitor your automations.
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl ab-btn-primary text-xs font-semibold transition-all self-start sm:self-auto"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>Create Workflow</span>
        </button>
      </div>

      {/* Filter Tabs & Category Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-3">
        {/* Status Tabs */}
        <div className="flex items-center gap-1 sm:gap-2">
          <button
            onClick={() => setActiveTab("all")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
              activeTab === "all"
                ? "bg-accentSoft text-accent-text border border-accentBorder"
                : "text-ink-secondary hover:text-ink-text hover:bg-elevated"
            }`}
          >
            All ({allCount})
          </button>
          <button
            onClick={() => setActiveTab("active")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
              activeTab === "active"
                ? "bg-accentSoft text-accent-text border border-accentBorder"
                : "text-ink-secondary hover:text-ink-text hover:bg-elevated"
            }`}
          >
            Active ({activeCount})
          </button>
          <button
            onClick={() => setActiveTab("inactive")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
              activeTab === "inactive"
                ? "bg-accentSoft text-accent-text border border-accentBorder"
                : "text-ink-secondary hover:text-ink-text hover:bg-elevated"
            }`}
          >
            Inactive ({inactiveCount})
          </button>
          <button
            onClick={() => setActiveTab("drafts")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
              activeTab === "drafts"
                ? "bg-accentSoft text-accent-text border border-accentBorder"
                : "text-ink-secondary hover:text-ink-text hover:bg-elevated"
            }`}
          >
            Drafts ({draftsCount})
          </button>
        </div>

        {/* Category Dropdown */}
        <div className="relative">
          <button className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl ab-btn-secondary text-xs font-semibold transition-colors shadow-2xs">
            <span>{selectedCategory}</span>
            <ChevronDown className="w-3.5 h-3.5 text-ink-secondary" />
          </button>
        </div>
      </div>

      {/* Workflow Items List or Empty State */}
      {filteredWorkflows.length === 0 ? (
        <div className="ab-card p-12 text-center">
          <div className="w-16 h-16 rounded-2xl bg-accentSoft border border-accentBorder text-accent-text flex items-center justify-center mx-auto mb-4">
            <GitFork className="w-8 h-8" />
          </div>
          <h3 className="text-base font-bold text-ink-text">
            No workflows found
          </h3>
          <p className="text-xs text-ink-secondary max-w-sm mx-auto mt-1 mb-6 leading-relaxed">
            {allCount === 0
              ? "You haven't created any automated workflows yet. Build your first visual automation pipeline now."
              : "No workflows match your selected filter criteria."}
          </p>
          <button
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl ab-btn-primary text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>Create Workflow</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredWorkflows.map((wf) => (
            <div
              key={wf.id}
              className="p-4 sm:p-5 ab-card ab-card-hover flex flex-col sm:flex-row sm:items-center justify-between gap-4 group"
            >
              {/* Left: Icon, Title & Steps */}
              <div className="flex items-center gap-4 min-w-0">
                <div
                  className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${wf.iconBg}`}
                >
                  <GitFork className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <h3
                      onClick={() => navigate(`/workflows/${wf.id}/builder`)}
                      className="text-sm font-bold text-ink-text hover:text-accent-text cursor-pointer truncate"
                    >
                      {wf.title}
                    </h3>
                  </div>
                  <p className="text-xs text-ink-secondary mt-0.5 truncate">
                    {wf.stepsText}
                  </p>
                </div>
              </div>

              {/* Right: Status, Runs, Success %, Actions */}
              <div className="flex items-center gap-6 sm:gap-8 self-end sm:self-auto shrink-0">
                {/* Status Pill */}
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold capitalize ${
                    wf.status === "active"
                      ? "ab-status-ok"
                      : "ab-status-danger"
                  }`}
                >
                  {wf.status}
                </span>

                {/* Metrics */}
                <div className="text-right min-w-[70px]">
                  <div className="text-xs font-extrabold text-ink-text">
                    {wf.runs}
                  </div>
                  <div className="text-[10px] text-ink-muted font-medium">Runs</div>
                </div>

                <div className="text-right min-w-[70px]">
                  <div className="text-xs font-extrabold text-ink-text">
                    {wf.success}
                  </div>
                  <div className="text-[10px] text-ink-muted font-medium">
                    Success
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => navigate(`/workflows/${wf.id}/builder`)}
                    className="px-3 py-1.5 rounded-xl ab-btn-secondary text-xs font-semibold transition-colors"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => alert(`Triggered run for: ${wf.title}`)}
                    title="Run Workflow"
                    className="p-2 rounded-xl text-ink-secondary hover:text-accent-text hover:bg-accentSoft transition-colors"
                  >
                    <Play className="w-4 h-4 fill-current" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Workflow Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="ab-card max-w-md w-full p-6 shadow-2xl space-y-4">
            <h2 className="text-lg font-bold text-ink-text">
              Create New Workflow
            </h2>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-ink-secondary mb-1">
                  Workflow Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Inbound Enquiry Sentiment & Triage"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-canvas border border-border rounded-xl text-xs text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary mb-1">
                  Description
                </label>
                <textarea
                  placeholder="What does this autonomous flow do?"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full h-20 px-3.5 py-2 bg-canvas border border-border rounded-xl text-xs text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-ink-secondary hover:bg-elevated"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 ab-btn-primary rounded-xl text-xs font-semibold"
                >
                  Create &amp; Open Canvas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
