import React, { useState, useEffect } from "react";
import { useParams, useSearchParams, useNavigate, Link } from "react-router-dom";
import api from "../../../lib/axios.js";
import { useAuthStore } from "../../../store/authStore.js";
import { resolveUserDestination } from "../../../utils/navigationResolver.js";
import { BrandLogo } from "../../../components/common/BrandLogo.jsx";
import {
  Building2,
  CheckCircle2,
  ArrowRight,
  Loader2,
  AlertCircle,
  Shield,
  User,
  KeyRound,
  Mail,
  Lock,
  Sparkles,
  Users
} from "lucide-react";

export const AcceptInvitationPage = () => {
  const { token: paramToken } = useParams();
  const [searchParams] = useSearchParams();
  const rawToken = paramToken || searchParams.get("token") || searchParams.get("code") || "";

  const navigate = useNavigate();
  const { isAuthenticated, user, setWorkspace, setAuth } = useAuthStore();

  const [inputToken, setInputToken] = useState(rawToken);
  const [activeToken, setActiveToken] = useState(rawToken);

  const [loading, setLoading] = useState(!!rawToken);
  const [submitting, setSubmitting] = useState(false);
  const [invitation, setInvitation] = useState(null);
  const [error, setError] = useState("");

  // Mode: 'register' or 'login'
  const [authMode, setAuthMode] = useState("register");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");

  // Direct Employee Login on /employee/join
  const [directEmail, setDirectEmail] = useState("");
  const [directPassword, setDirectPassword] = useState("");
  const [directLoading, setDirectLoading] = useState(false);
  const [directError, setDirectError] = useState("");
  const [companySlug, setCompanySlug] = useState("");
  const [showTokenFallback, setShowTokenFallback] = useState(false);

  useEffect(() => {
    if (!activeToken) {
      setLoading(false);
      setInvitation(null);
      return;
    }

    const verify = async () => {
      try {
        setLoading(true);
        setError("");
        const res = await api.get(`/invitations/verify?token=${encodeURIComponent(activeToken)}`);
        const data = res?.data?.data || res?.data || res;
        setInvitation(data);
        if (data.name) setName(data.name);
        localStorage.setItem("flowmind_pending_invite_token", activeToken);
      } catch (err) {
        localStorage.removeItem("flowmind_pending_invite_token");
        setError(
          err.response?.data?.message ||
          err.message ||
          "This invitation link is invalid or has expired."
        );
      } finally {
        setLoading(false);
      }
    };

    verify();
  }, [activeToken]);

  const handleManualCodeSubmit = (e) => {
    e.preventDefault();
    if (!inputToken.trim()) return;

    let cleanToken = inputToken.trim();
    if (cleanToken.includes("token=")) {
      try {
        const url = new URL(cleanToken);
        cleanToken = url.searchParams.get("token") || cleanToken;
      } catch {
        const match = cleanToken.match(/token=([a-zA-Z0-9_-]+)/);
        if (match) cleanToken = match[1];
      }
    }
    setActiveToken(cleanToken);
  };

  // Flow 7: Existing Employee Login & Accept
  const handleAcceptLoggedIn = async () => {
    try {
      setSubmitting(true);
      setError("");
      const res = await api.post("/invitations/accept", { token: activeToken });
      localStorage.removeItem("flowmind_pending_invite_token");
      localStorage.removeItem("flowmind_onboarding_incomplete");
      const ws = res?.data?.data?.workspace || res?.data?.workspace || res?.workspace;
      if (ws) {
        setWorkspace(ws);
      }
      navigate("/dashboard");
    } catch (err) {
      setError(err.response?.data?.message || err.message || "Failed to accept invitation.");
    } finally {
      setSubmitting(false);
    }
  };

  // Flow 6: New Employee Sign Up & Accept
  const handleRegisterAndAccept = async (e) => {
    e.preventDefault();
    setAuthError("");
    if (!name.trim() || !password.trim()) {
      setAuthError("Name and password are required.");
      return;
    }
    if (password.length < 6) {
      setAuthError("Password must be at least 6 characters.");
      return;
    }

    try {
      setSubmitting(true);
      const res = await api.post("/invitations/accept-register", {
        token: activeToken,
        name: name.trim(),
        password
      });

      const data = res?.data?.data || res?.data;
      const { token: authToken, user: newUser, workspace: ws, workspaces } = data;

      localStorage.removeItem("flowmind_pending_invite_token");
      localStorage.removeItem("flowmind_onboarding_incomplete");
      localStorage.removeItem("flowmind_onboarding_step");

      setAuth({
        token: authToken,
        user: newUser,
        workspace: ws,
        workspaces: workspaces || [ws]
      });

      navigate("/dashboard");
    } catch (err) {
      setAuthError(err.response?.data?.message || err.message || "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginAndAccept = async (e) => {
    e.preventDefault();
    setAuthError("");
    if (!password.trim()) {
      setAuthError("Password is required.");
      return;
    }

    try {
      setSubmitting(true);
      // 1. Authenticate user
      const loginRes = await api.post("/auth/login", {
        email: invitation.email,
        password
      });

      const loginData = loginRes?.data?.data || loginRes?.data;
      const authToken = loginData?.token;
      const loggedUser = loginData?.user;

      localStorage.setItem("token", authToken);
      localStorage.setItem("user", JSON.stringify(loggedUser));

      // 2. Accept invitation
      const acceptRes = await api.post(
        "/invitations/accept",
        { token: activeToken },
        { headers: { Authorization: `Bearer ${authToken}` } }
      );

      const ws = acceptRes?.data?.data?.workspace || acceptRes?.data?.workspace || acceptRes?.workspace;
      localStorage.removeItem("flowmind_pending_invite_token");
      localStorage.removeItem("flowmind_onboarding_incomplete");

      setAuth({
        token: authToken,
        user: loggedUser,
        workspace: ws,
        workspaces: ws ? [ws] : []
      });

      navigate("/dashboard");
    } catch (err) {
      setAuthError(err.response?.data?.message || err.message || "Login failed. Check your password.");
    } finally {
      setSubmitting(false);
    }
  };

  // Direct Employee Login handler for returning employees visiting /employee/join
  const handleDirectEmployeeLogin = async (e) => {
    e.preventDefault();
    setDirectError("");
    if (!directEmail.trim() || !directPassword.trim()) {
      setDirectError("Please enter your employee email and password.");
      return;
    }

    try {
      setDirectLoading(true);
      const res = await api.post("/auth/login", {
        email: directEmail.trim(),
        password: directPassword
      });

      const { token: authToken, user: loggedUser, workspace: ws, workspaces = [] } = res.data?.data || res.data;
      localStorage.setItem("token", authToken);
      localStorage.setItem("user", JSON.stringify(loggedUser));
      localStorage.removeItem("flowmind_onboarding_incomplete");
      localStorage.removeItem("flowmind_onboarding_step");
      localStorage.setItem("flowmind_setup_completed", "true");

      setAuth({
        token: authToken,
        user: loggedUser,
        workspace: ws,
        workspaces: workspaces.length > 0 ? workspaces : (ws ? [ws] : [])
      });

      const target = resolveUserDestination({
        isAuthenticated: true,
        user: loggedUser,
        workspaces,
        currentWorkspace: ws
      });

      navigate(target === "/onboarding" ? "/dashboard" : target);
    } catch (err) {
      setDirectError(
        err.response?.data?.message ||
        err.message ||
        "Invalid employee credentials. Please check your email and password."
      );
    } finally {
      setDirectLoading(false);
    }
  };

  const handleOpenCompanyPage = (e) => {
    e.preventDefault();
    if (!companySlug.trim()) return;
    const cleanSlug = companySlug.trim().toLowerCase().replace(/\s+/g, "-");
    navigate(`/company/${cleanSlug}/join`);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col items-center justify-center p-4 font-sans">
        <Loader2 className="w-8 h-8 text-accent-text animate-spin mb-3" />
        <p className="text-xs text-ink-secondary font-medium">Verifying employee invitation token...</p>
      </div>
    );
  }

  // Case 1: Visited /employee/join without a token -> Dedicated Employee Onboarding & Verification Portal
  if (!activeToken && !invitation) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col items-center justify-center p-4 sm:p-6 font-sans">
        <div className="w-full max-w-md ab-card rounded-3xl p-8 space-y-6">
          {/* Header */}
          <div className="text-center space-y-2">
            <div className="flex justify-center mb-3">
              <BrandLogo size="lg" to="/" />
            </div>
            <span className="px-3 py-1 rounded-full bg-accentSoft text-accent-text border border-accentBorder text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              <span>Employee Onboarding Portal</span>
            </span>
            <h1 className="text-2xl font-extrabold text-ink-text pt-1 tracking-tight">
              Join Your Organization
            </h1>
            <p className="text-xs text-ink-secondary leading-relaxed">
              Staff joining AutoBiz must be invited via Company QR Code or an Owner invitation token.
            </p>
          </div>

          {/* Already registered staff card */}
          <div className="p-4 rounded-2xl bg-elevated/50 border border-border text-center space-y-2.5">
            <p className="text-xs font-semibold text-ink-text">
              Already an approved employee?
            </p>
            <p className="text-[11px] text-ink-secondary leading-relaxed">
              All staff members (Sales, Support, Delivery) log in through the main AutoBiz login page.
            </p>
            <Link
              to="/login"
              className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl ab-btn-primary font-semibold text-xs transition-all cursor-pointer"
            >
              <span>Go to Login Page</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* Verification Form by Invitation Token */}
          <div className="space-y-4 pt-1">
            <form onSubmit={handleManualCodeSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  Have an Invitation Token or Link?
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={inputToken}
                    onChange={(e) => setInputToken(e.target.value)}
                    placeholder="Paste token or invitation URL"
                    className="w-full pl-9 pr-3.5 py-2.5 bg-canvas border border-border rounded-xl text-xs text-ink-text placeholder:text-ink-muted focus:outline-none focus:border-accent font-mono"
                    required
                  />
                  <KeyRound className="w-4 h-4 text-ink-muted absolute left-3 top-3 pointer-events-none" />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 px-4 rounded-xl ab-btn-primary font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Verify &amp; Accept Invitation</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* QR Code Joining Info */}
          <div className="p-4 rounded-2xl bg-elevated/40 border border-border space-y-2">
            <div className="flex items-start gap-2.5">
              <span className="text-base">📱</span>
              <div className="text-xs text-ink-secondary">
                <span className="font-bold text-accent-text">Join via Company QR Code:</span>
                <p className="text-ink-muted text-[11px] mt-0.5 leading-relaxed">
                  Ask your Business Owner to generate a staff QR code from Owner Dashboard → Team. Scanning it opens your organization&apos;s direct join request page.
                </p>
              </div>
            </div>
          </div>

          {/* Footer link for business owners */}
          <div className="text-center pt-2 border-t border-border">
            <p className="text-xs text-ink-secondary">
              Are you a business owner looking to create a new workspace?
            </p>
            <Link
              to="/register"
              className="text-xs font-bold text-accent-text hover:text-accent transition-colors inline-block mt-0.5"
            >
              Sign Up as Business Owner →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Case 2: Invalid, expired, or revoked invitation
  if (error || !invitation) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col items-center justify-center p-4 font-sans">
        <div className="w-full max-w-md ab-card rounded-3xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl ab-status-danger flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-ink-text">Invitation Invalid or Expired</h2>
          <p className="text-xs text-ink-secondary leading-relaxed">
            {error || "This invitation link is no longer valid. Please ask the organization owner to send a new invite."}
          </p>
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              onClick={() => {
                setActiveToken("");
                setInputToken("");
                setError("");
              }}
              className="px-4 py-2.5 rounded-xl ab-btn-secondary text-xs font-semibold cursor-pointer"
            >
              Enter Another Token
            </button>
            <Link
              to="/login"
              className="px-4 py-2.5 rounded-xl ab-btn-primary text-xs font-semibold"
            >
              Sign In to AutoBiz
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const categoryName = invitation.category || invitation.department || "Sales";
  const positionTitle = `${categoryName} Employee`;

  return (
    <div className="min-h-screen bg-canvas flex flex-col items-center justify-center p-4 sm:p-6 font-sans">
      <div className="w-full max-w-lg ab-card rounded-3xl p-8 space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="flex justify-center mb-3">
            <BrandLogo size="lg" to="/" />
          </div>
          <span className="px-3 py-1 rounded-full bg-accentSoft text-accent-text border border-accentBorder text-xs font-bold uppercase tracking-wider">
            Employee Invitation
          </span>
          <h1 className="text-xl font-bold text-ink-text pt-1">
            Welcome to AutoBiz
          </h1>
          <p className="text-xs text-ink-secondary">
            You have been invited to join <strong className="text-ink-text">{invitation.workspace?.name || "the company"}</strong>
          </p>
        </div>

        {/* Invited Details Card */}
        <div className="p-4 rounded-2xl bg-elevated/50 border border-border space-y-2.5 text-xs">
          <div className="flex items-center justify-between text-ink-secondary">
            <span className="text-ink-muted">Company:</span>
            <span className="font-bold text-ink-text flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-accent-text" />
              <span>{invitation.workspace?.name}</span>
            </span>
          </div>
          <div className="flex items-center justify-between text-ink-secondary">
            <span className="text-ink-muted">Position:</span>
            <span className="font-bold ab-status-ok px-2 py-0.5 rounded">
              {positionTitle}
            </span>
          </div>
          <div className="flex items-center justify-between text-ink-secondary">
            <span className="text-ink-muted">Invited Email:</span>
            <span className="font-mono font-semibold text-ink-text">{invitation.email}</span>
          </div>

          {invitation.permissions && invitation.permissions.length > 0 && (
            <div className="pt-2 border-t border-border">
              <span className="text-[11px] font-semibold text-ink-muted block mb-1">
                Authorized Permissions:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {invitation.permissions.map((p) => (
                  <span
                    key={p}
                    className="text-[10px] font-medium px-2 py-0.5 rounded bg-surface border border-border text-ink-secondary"
                  >
                    {p.replace(":", " • ")}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Case A: Already logged in as the invited email */}
        {isAuthenticated && user?.email?.toLowerCase() === invitation.email?.toLowerCase() ? (
          <div className="space-y-4 pt-1">
            <div className="p-3 rounded-xl bg-accentSoft border border-accentBorder text-center text-xs text-accent-text">
              Currently signed in as <strong className="text-ink-text">{user.email}</strong>
            </div>
            <button
              onClick={handleAcceptLoggedIn}
              disabled={submitting}
              className="w-full py-3 px-4 rounded-xl ab-btn-primary font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>Accept Invitation &amp; Enter {categoryName} Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        ) : (
          /* Case B: Employee needs to Sign Up or Log In */
          <div className="space-y-4 pt-1">
            <div className="flex border-b border-border text-xs font-semibold">
              <button
                type="button"
                onClick={() => setAuthMode("register")}
                className={`flex-1 py-2.5 text-center transition-colors border-b-2 cursor-pointer ${
                  authMode === "register"
                    ? "border-accent text-accent-text font-bold"
                    : "border-transparent text-ink-secondary hover:text-ink-text"
                }`}
              >
                Create Employee Account
              </button>
              <button
                type="button"
                onClick={() => setAuthMode("login")}
                className={`flex-1 py-2.5 text-center transition-colors border-b-2 cursor-pointer ${
                  authMode === "login"
                    ? "border-accent text-accent-text font-bold"
                    : "border-transparent text-ink-secondary hover:text-ink-text"
                }`}
              >
                Login to Existing Account
              </button>
            </div>

            {authError && (
              <div className="p-3 rounded-xl ab-status-danger text-xs">
                {authError}
              </div>
            )}

            {authMode === "register" ? (
              <form onSubmit={handleRegisterAndAccept} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary mb-1">
                    Your Full Name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Amit Sharma"
                    className="w-full px-3.5 py-2.5 bg-canvas border border-border rounded-xl text-xs text-ink-text focus:outline-none focus:border-accent"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink-secondary mb-1">
                    Verified Invited Email
                  </label>
                  <input
                    type="email"
                    value={invitation.email}
                    disabled
                    className="w-full px-3.5 py-2.5 bg-elevated border border-border rounded-xl text-xs text-ink-muted cursor-not-allowed font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink-secondary mb-1">
                    Create Password
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 bg-canvas border border-border rounded-xl text-xs text-ink-text focus:outline-none focus:border-accent"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full mt-2 py-3 px-4 rounded-xl ab-btn-primary font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <span>Create Account &amp; Open {categoryName} Dashboard</span>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLoginAndAccept} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary mb-1">
                    Invited Email Address
                  </label>
                  <input
                    type="email"
                    value={invitation.email}
                    disabled
                    className="w-full px-3.5 py-2.5 bg-elevated border border-border rounded-xl text-xs text-ink-muted cursor-not-allowed font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink-secondary mb-1">
                    Your AutoBiz Password
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 bg-canvas border border-border rounded-xl text-xs text-ink-text focus:outline-none focus:border-accent"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full mt-2 py-3 px-4 rounded-xl ab-btn-primary font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <span>Sign In &amp; Open {categoryName} Dashboard</span>
                  )}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
