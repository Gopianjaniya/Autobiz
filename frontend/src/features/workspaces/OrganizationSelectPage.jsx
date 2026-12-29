import React from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { useAuthStore } from "../../store/authStore.js";
import { BrandLogo } from "../../components/common/BrandLogo.jsx";
import {
  Building2,
  ArrowRight,
  Shield,
  Plus,
  CheckCircle2,
  LogOut,
  Sparkles,
  AlertCircle
} from "lucide-react";

export const OrganizationSelectPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const errorParam = searchParams.get("error");
  const { user, workspaces = [], setWorkspace, logout } = useAuthStore();

  const handleSelect = (ws) => {
    setWorkspace(ws);
    navigate("/dashboard");
  };

  const roleTitleMap = {
    owner: "Owner (Full Admin)",
    admin: "Administrator",
    sales: "Sales Specialist",
    support: "Support Specialist",
    delivery: "Delivery Officer",
    editor: "Editor",
    member: "Team Member",
    viewer: "Viewer",
  };

  const roleBadgeColors = {
    owner: "ab-status-warn",
    admin: "bg-accentSoft text-accent-text border-accentBorder",
    sales: "bg-accentSoft text-accent-text border-accentBorder",
    support: "ab-status-ok",
    delivery: "ab-status-info",
  };

  return (
    <div className="min-h-screen bg-canvas flex flex-col justify-center items-center p-4 sm:p-6 font-sans">
      <div className="w-full max-w-xl space-y-6">
        {/* Header Branding */}
        <div className="text-center space-y-2">
          <div className="flex justify-center mb-3">
            <BrandLogo size="lg" to="/" />
          </div>
          <h1 className="text-2xl font-extrabold text-ink-text tracking-tight">
            Select Organization
          </h1>
          <p className="text-xs text-ink-secondary">
            Welcome back, <strong className="text-ink-text">{user?.name || user?.email}</strong>. Choose an organization to access its role-based dashboard.
          </p>
        </div>

        {/* Revoked Access Banner if membership was removed */}
        {errorParam === "membership_revoked" && (
          <div className="p-4 rounded-2xl ab-status-danger text-xs flex items-start gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-1.5 flex-1">
              <p className="font-bold">Organization Access Revoked</p>
              <p className="opacity-90 leading-relaxed">
                Your membership for this organization has been revoked or removed by the Owner. To request rejoining, scan the company QR code or open the staff join page.
              </p>
              <div className="pt-1">
                <Link
                  to="/employee/join"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg ab-status-danger text-xs font-semibold transition-opacity hover:opacity-85"
                >
                  <span>Rejoin via Company QR</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Organizations List */}
        <div className="ab-card rounded-3xl p-6 space-y-3">
          <div className="flex items-center justify-between px-1 mb-2">
            <span className="text-xs font-bold text-ink-secondary uppercase tracking-wider">
              Your Active Organizations ({workspaces.length})
            </span>
            <Link
              to="/onboarding"
              className="text-xs font-semibold text-accent-text hover:text-accent transition-colors inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Organization</span>
            </Link>
          </div>

          {workspaces.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <Building2 className="w-10 h-10 text-ink-muted mx-auto" />
              <p className="text-xs font-semibold text-ink-text">
                No organizations associated with your account
              </p>
              <Link to="/onboarding" className="inline-block pt-2">
                <button className="px-5 py-2.5 rounded-xl ab-btn-primary text-xs font-bold transition-all">
                  Set Up Company
                </button>
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5">
              {workspaces.map((ws) => {
                const wsId = ws._id || ws.id;
                const rawRole = (ws.role || user?.role || "member").toLowerCase();
                const roleLabel = roleTitleMap[rawRole] || rawRole;
                const badgeColor = roleBadgeColors[rawRole] || "bg-elevated text-ink-secondary border-border";

                return (
                  <button
                    key={wsId}
                    type="button"
                    onClick={() => handleSelect(ws)}
                    className="w-full p-4 ab-card ab-card-hover bg-elevated/40 text-left flex items-center justify-between group focus:outline-none"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl ab-brand-grad flex items-center justify-center text-white font-bold text-sm shrink-0 group-hover:scale-105 transition-transform">
                        {(ws.name?.[0] || "O").toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-ink-text group-hover:text-accent-text transition-colors truncate">
                          {ws.name}
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeColor}`}>
                            {roleLabel}
                          </span>
                          <span className="text-[10px] text-ink-muted capitalize">
                            {ws.plan || "Pro"} plan
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-ink-muted group-hover:text-accent-text transition-colors shrink-0">
                      <span className="text-xs font-semibold hidden sm:inline">Enter Dashboard</span>
                      <ArrowRight className="w-4 h-4" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer logout */}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={logout}
            className="text-xs text-ink-muted hover:text-status-danger transition-colors flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out of account</span>
          </button>
        </div>
      </div>
    </div>
  );
};

