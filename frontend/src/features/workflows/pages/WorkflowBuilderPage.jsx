import React, { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import { workflowsApi } from "../workflows.api.js";
import {
  ArrowLeft,
  Save,
  Send,
  Plus,
  Search,
  Webhook,
  Clock,
  Mail,
  Hand,
  Bot,
  GitBranch,
  CheckCircle2,
  Users,
  CheckSquare,
  Sparkles,
  Play,
  Layers,
  ChevronRight,
} from "lucide-react";

export const WorkflowBuilderPage = () => {
  const { id } = useParams();
  const [workflowTitle, setWorkflowTitle] = useState("Customer Support Automation");
  const [status, setStatus] = useState("Draft");
  const [searchNode, setSearchNode] = useState("");
  const [selectedNodeId, setSelectedNodeId] = useState("ai_classifier");
  const [saveMessage, setSaveMessage] = useState("");

  const { data } = useQuery({
    queryKey: ["workflows", id],
    queryFn: () => workflowsApi.getById(id),
    enabled: !!id && id !== "new",
  });

  useEffect(() => {
    if (data?.data?.workflow?.title) {
      setWorkflowTitle(data.data.workflow.title);
      setStatus(data.data.workflow.status === "active" ? "Active" : "Draft");
    }
  }, [data]);

  // Nodes for the canvas matching Image 2
  const [canvasNodes, setCanvasNodes] = useState([
    {
      id: "node_webhook",
      type: "trigger",
      name: "Webhook",
      desc: "New Enquiry",
      color: "bg-[#EA580C]",
      x: 40,
      y: 180,
    },
    {
      id: "node_ai",
      type: "ai",
      name: "AI Classifier",
      desc: "Identify Category",
      color: "bg-[#C2410C]",
      x: 230,
      y: 180,
    },
    {
      id: "node_sales",
      type: "action",
      name: "Sales",
      desc: "Assign to Sales Team",
      color: "bg-[#EA580C]",
      x: 430,
      y: 70,
    },
    {
      id: "node_support",
      type: "action",
      name: "Support",
      desc: "Assign to Support Team",
      color: "bg-[#0EA5E9]",
      x: 430,
      y: 180,
    },
    {
      id: "node_delivery",
      type: "action",
      name: "Delivery",
      desc: "Assign to Delivery Team",
      color: "bg-[#E11D48]",
      x: 430,
      y: 290,
    },
    {
      id: "node_email",
      type: "action",
      name: "Send Email",
      desc: "Confirmation",
      color: "bg-[#E11D48]",
      x: 650,
      y: 110,
    },
    {
      id: "node_task",
      type: "action",
      name: "Create Task",
      desc: "In Team Board",
      color: "bg-[#0EA5E9]",
      x: 650,
      y: 240,
    },
  ]);

  const paletteNodes = [
    { id: "webhook", name: "Webhook", category: "Triggers", icon: Webhook, color: "text-accent-text bg-accentSoft" },
    { id: "schedule", name: "Schedule", category: "Triggers", icon: Clock, color: "text-status-warn bg-[rgba(245,158,11,0.12)]" },
    { id: "email", name: "Email", category: "Triggers", icon: Mail, color: "text-status-danger bg-[rgba(225,29,72,0.12)]" },
    { id: "manual", name: "Manual", category: "Triggers", icon: Hand, color: "text-accent-text bg-accentSoft" },
    { id: "ai_classifier", name: "AI Classifier", category: "AI Nodes", icon: Bot, color: "text-accent-text bg-accentSoft" },
    { id: "ai_assistant", name: "AI Assistant", category: "AI Nodes", icon: Sparkles, color: "text-status-info bg-[rgba(14,165,233,0.12)]" },
    { id: "condition", name: "Condition", category: "Logic", icon: GitBranch, color: "text-status-ok bg-[rgba(16,185,129,0.12)]" },
  ].filter((n) => n.name.toLowerCase().includes(searchNode.toLowerCase()));

  const handleAddNodeToCanvas = (item) => {
    const newNode = {
      id: `node_${Date.now()}`,
      type: item.category.toLowerCase(),
      name: item.name,
      desc: "Configured step",
      color: "bg-accent-solid",
      x: 500,
      y: 200,
    };
    setCanvasNodes([...canvasNodes, newNode]);
    setSelectedNodeId(newNode.id);
  };

  const handleSave = () => {
    setSaveMessage("Saved as Draft");
    setTimeout(() => setSaveMessage(""), 2000);
  };

  const handlePublish = () => {
    setStatus("Active");
    setSaveMessage("Workflow Published Live!");
    setTimeout(() => setSaveMessage(""), 2000);
  };

  return (
    <div className="h-[calc(100vh-6rem)] flex flex-col bg-canvas rounded-2xl overflow-hidden border border-border shadow-card font-sans">
      {/* Top Builder Bar */}
      <div className="h-16 px-6 bg-surface border-b border-border flex items-center justify-between shrink-0">
        <div className="flex items-center gap-4">
          <Link
            to="/workflows"
            className="p-2 rounded-xl text-ink-secondary hover:text-ink-text hover:bg-elevated transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>

          <div className="flex items-center gap-3">
            <input
              type="text"
              value={workflowTitle}
              onChange={(e) => setWorkflowTitle(e.target.value)}
              className="text-base font-bold text-ink-text bg-transparent border-b border-transparent hover:border-border2 focus:border-accent focus:outline-none px-1 py-0.5"
            />
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider ${
                status === "Active"
                  ? "ab-status-ok"
                  : "ab-status-warn"
              }`}
            >
              {status}
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-3">
          {saveMessage && (
            <span className="text-xs font-semibold text-status-ok animate-fade-in">
              {saveMessage}
            </span>
          )}

          <button
            onClick={handleSave}
            className="px-4 py-2 rounded-xl ab-btn-secondary text-xs font-semibold transition-colors"
          >
            Save
          </button>

          <button
            onClick={handlePublish}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl ab-btn-primary text-xs font-semibold transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Publish</span>
          </button>
        </div>
      </div>

      {/* Main Workspace: Left Node Palette + Center Interactive Canvas */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Add Nodes Sidebar */}
        <div className="w-64 bg-side border-r border-border flex flex-col shrink-0">
          <div className="p-4 border-b border-border">
            <h3 className="text-xs font-bold text-ink-text uppercase tracking-wider mb-2">
              Add Nodes
            </h3>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
              <input
                type="text"
                placeholder="Search nodes..."
                value={searchNode}
                onChange={(e) => setSearchNode(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-canvas border border-border rounded-xl text-xs text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
            {paletteNodes.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.id}
                  onClick={() => handleAddNodeToCanvas(item)}
                  className="p-2.5 rounded-xl border border-border hover:border-accentBorder bg-surface hover:bg-accentSoft flex items-center justify-between cursor-pointer transition-all group shadow-2xs"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${item.color}`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <span className="text-xs font-semibold text-ink-text group-hover:text-accent-text">
                      {item.name}
                    </span>
                  </div>
                  <Plus className="w-3.5 h-3.5 text-ink-muted group-hover:text-accent-text" />
                </div>
              );
            })}
          </div>

          <div className="p-3 border-t border-border text-[11px] text-ink-muted text-center">
            Click any node to append to canvas
          </div>
        </div>

        {/* Center Dotted Grid Canvas */}
        <div className="flex-1 relative overflow-auto bg-canvas select-none p-8 flex items-center justify-center min-w-[800px]">
          {/* Subtle dot pattern background */}
          <div
            className="absolute inset-0 opacity-40 pointer-events-none"
            style={{
              backgroundImage:
                "radial-gradient(var(--border2) 1px, transparent 1px)",
              backgroundSize: "20px 20px",
            }}
          />

          {/* SVG Connection Lines */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none stroke-border2 stroke-[2] fill-none">
            {/* Webhook -> AI Classifier */}
            <path d="M 180 205 C 205 205, 205 205, 230 205" />
            {/* AI Classifier -> Sales */}
            <path d="M 370 205 C 400 205, 400 95, 430 95" stroke="var(--acc)" />
            {/* AI Classifier -> Support */}
            <path d="M 370 205 C 400 205, 400 205, 430 205" stroke="var(--c3)" />
            {/* AI Classifier -> Delivery */}
            <path d="M 370 205 C 400 205, 400 315, 430 315" stroke="var(--c2)" />
            {/* Sales -> Send Email */}
            <path d="M 570 95 C 610 95, 610 135, 650 135" stroke="var(--acc)" />
            {/* Support -> Create Task */}
            <path d="M 570 205 C 610 205, 610 265, 650 265" stroke="var(--c3)" />
          </svg>

          {/* Canvas Nodes matching Image 2 */}
          <div className="relative w-[850px] h-[450px]">
            {canvasNodes.map((node) => {
              const isSelected = selectedNodeId === node.id;
              return (
                <div
                  key={node.id}
                  onClick={() => setSelectedNodeId(node.id)}
                  style={{ left: `${node.x}px`, top: `${node.y}px` }}
                  className={`absolute w-36 sm:w-40 bg-surface rounded-2xl border p-3 shadow-card cursor-pointer transition-all hover:scale-105 z-10 ${
                    isSelected
                      ? "border-accent ring-2 ring-accentSoft shadow-lg"
                      : "border-border"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-7 h-7 rounded-xl ${node.color} text-white flex items-center justify-center shrink-0 shadow-xs`}
                    >
                      {node.name.includes("AI") ? (
                        <Bot className="w-3.5 h-3.5" />
                      ) : node.name.includes("Email") ? (
                        <Mail className="w-3.5 h-3.5" />
                      ) : node.name.includes("Task") ? (
                        <CheckSquare className="w-3.5 h-3.5" />
                      ) : node.name.includes("Webhook") ? (
                        <Webhook className="w-3.5 h-3.5" />
                      ) : (
                        <Users className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-ink-text truncate">
                        {node.name}
                      </div>
                      <div className="text-[10px] text-ink-muted truncate">
                        {node.desc}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
