import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuthStore } from "../../../store/authStore.js";
import api from "../../../lib/axios.js";
import { resolveUserDestination } from "../../../utils/navigationResolver.js";
import { BrandLogo } from "../../../components/common/BrandLogo.jsx";
import {
  Clock,
  RotateCw,
  LogOut,
} from "lucide-react";

export const ApprovalPendingPage = () => {
  const navigate = useNavigate();
  const { user, setAuth, logout } = useAuthStore();
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState("");

  const savedPending = localStorage.getItem("flowmind_pending_approval");
  const pendingData = savedPending ? JSON.parse(savedPending) : null;

  const handleCheckStatus = async () => {
    try {
      setChecking(true);
      setMessage("");
      const res = await api.get("/auth/me");
      const payload = res?.data?.data || res?.data || res || {};
      const { workspaces = [], pendingJoinRequest, user: freshUser } = payload;
      const nextUser = freshUser || user;

      if (workspaces && workspaces.length > 0) {
        localStorage.removeItem("flowmind_pending_approval");
        setAuth({
          token: localStorage.getItem("token"),
          user: nextUser,
          workspace: workspaces[0],
          workspaces
        });
        const target = resolveUserDestination({
          isAuthenticated: true,
          user: nextUser,
          workspaces,
          currentWorkspace: workspaces[0]
        });
        navigate(target === "/onboarding" ? "/dashboard" : target);
        return;
      }

      if (pendingJoinRequest) {
        localStorage.setItem("flowmind_pending_approval", JSON.stringify(pendingJoinRequest));
        setMessage("Your request is still pending review by the organization Owner.");
      } else {
        setMessage("No active approval request found. You may join a company by scanning their QR code.");
      }
    } catch (err) {
      setMessage("Could not refresh status. Please try again in a few moments.");
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex flex-col items-center justify-center p-4 sm:p-6 font-sans">
      <div className="w-full max-w-md ab-card p-8 space-y-6 text-center">
        {/* Logo */}
        <div className="flex justify-center">
          <BrandLogo size="lg" to="/" />
        </div>

        {/* Badge */}
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full ab-status-warn text-xs font-medium">
          <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />
          <span>Membership under review</span>
        </div>

        {/* Title & Body */}
        <div>
          <h1 className="text-xl font-semibold text-ink-text tracking-tight">
            Approval pending
          </h1>
          <p className="text-xs text-ink-secondary mt-2 leading-relaxed">
            Your request to join <strong className="font-medium text-ink-text">{pendingData?.workspaceName || "your organization"}</strong> as <strong className="font-medium text-status-warn">{pendingData?.requestedCategory || "Sales"} staff</strong> is awaiting approval.
          </p>
        </div>

        {/* Info Card */}
        <div className="p-4 rounded-xl bg-elevated/50 border border-border text-left space-y-2.5 text-xs">
          <div className="flex items-center justify-between text-ink-text">
            <span className="text-ink-muted">Applicant</span>
            <span className="font-medium">{user?.name || user?.email}</span>
          </div>
          <div className="flex items-center justify-between text-ink-text">
            <span className="text-ink-muted">Organization</span>
            <span className="font-medium text-accent-text">{pendingData?.workspaceName || "Workspace"}</span>
          </div>
          <div className="flex items-center justify-between text-ink-text">
            <span className="text-ink-muted">Department</span>
            <span className="font-medium text-status-warn">{pendingData?.requestedCategory || "Sales"}</span>
          </div>
          <div className="pt-2 border-t border-border text-[11px] text-ink-secondary">
            Once the Owner approves your request on the <strong className="font-medium text-ink-text">Team</strong> page, click below to enter your dashboard.
          </div>
        </div>

        {message && (
          <div className="p-3 rounded-lg bg-elevated border border-border text-ink-secondary text-xs">
            {message}
          </div>
        )}

        {/* Action Controls */}
        <div className="space-y-3 pt-1">
          <button
            type="button"
            onClick={handleCheckStatus}
            disabled={checking}
            className="w-full py-2.5 px-4 rounded-lg ab-btn-primary font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
          >
            <RotateCw className={`w-4 h-4 ${checking ? "animate-spin" : ""}`} strokeWidth={1.5} />
            <span>{checking ? "Checking approval..." : "Check approval status"}</span>
          </button>

          <div className="flex items-center justify-between pt-2 border-t border-border text-xs">
            <Link
              to="/"
              className="text-ink-secondary hover:text-ink-text transition-colors"
            >
              Back to home
            </Link>

            <button
              type="button"
              onClick={() => {
                logout();
                localStorage.removeItem("flowmind_pending_approval");
                navigate("/login");
              }}
              className="text-status-danger hover:opacity-80 transition-opacity flex items-center gap-1 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

