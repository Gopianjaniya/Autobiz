import React, { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import api from "../../../lib/axios.js";
import { useAuthStore } from "../../../store/authStore.js";
import { BrandLogo } from "../../../components/common/BrandLogo.jsx";
import {
  Building2,
  Clock,
  ArrowRight,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Lock,
  Mail,
  User,
  Eye,
  EyeOff,
  RotateCw,
  LogOut,
  Phone,
} from "lucide-react";

export const CompanyJoinPage = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated, user, setAuth, logout, setWorkspace } = useAuthStore();

  const [company, setCompany] = useState(null);
  const [loadingCompany, setLoadingCompany] = useState(true);
  const [companyError, setCompanyError] = useState("");

  // Screen 3 Form States
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [department, setDepartment] = useState("Sales");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  // Screen 4 Submitted State
  const [isSubmitted, setIsSubmitted] = useState(false);

  // Status for already logged-in users
  const [requestStatusData, setRequestStatusData] = useState(null);
  const [loadingStatus, setLoadingStatus] = useState(false);

  // 1. Fetch public company info
  useEffect(() => {
    const fetchCompany = async () => {
      try {
        setLoadingCompany(true);
        setCompanyError("");
        const res = await api.get(`/workspaces/public/${slug}`);
        setCompany(res?.data?.data?.workspace || res?.data?.workspace);
      } catch (err) {
        setCompanyError(
          err.response?.data?.message || err.message || "Company not found"
        );
      } finally {
        setLoadingCompany(false);
      }
    };

    if (slug) fetchCompany();
  }, [slug]);

  // 2. Fetch employee status if logged in
  const fetchMyStatus = async () => {
    if (!isAuthenticated) return;
    try {
      setLoadingStatus(true);
      const res = await api.get(`/workspaces/${slug}/my-join-request`);
      const data = res?.data?.data || res?.data;
      setRequestStatusData(data);
      if (data?.request?.status === "pending") {
        setIsSubmitted(true);
      }
    } catch {
      // Ignore initial status errors
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated && slug) {
      fetchMyStatus();
    }
  }, [isAuthenticated, slug]);

  // Handle Send Join Request (Screen 3 -> Screen 4)
  const handleSendJoinRequest = async (e) => {
    e.preventDefault();
    setFormError("");

    if (!fullName.trim()) {
      setFormError("Please enter your full name.");
      return;
    }
    if (!email.trim()) {
      setFormError("Please enter your email address.");
      return;
    }
    if (!mobile.trim()) {
      setFormError("Please enter your mobile number.");
      return;
    }
    if (!password) {
      setFormError("Please enter a password.");
      return;
    }
    if (password.length < 6) {
      setFormError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setFormError("Passwords do not match.");
      return;
    }

    try {
      setSubmitting(true);

      // Step A: Register the employee user account (if not already logged in)
      let currentToken = localStorage.getItem("token");
      if (!isAuthenticated || !currentToken) {
        try {
          const regRes = await api.post("/auth/register", {
            name: fullName.trim(),
            email: email.trim(),
            phone: mobile.trim(),
            password,
            role: "employee",
          });
          const { token, user: newUser, workspace: ws, workspaces } =
            regRes.data?.data || regRes.data;
          currentToken = token;
          localStorage.setItem("token", token);
          localStorage.setItem("user", JSON.stringify(newUser));
          localStorage.removeItem("flowmind_onboarding_incomplete");
          setAuth({
            token,
            user: newUser,
            workspace: ws,
            workspaces: workspaces || [],
          });
        } catch (regErr) {
          // If already registered, attempt login with same credentials
          if (regErr.response?.status === 409) {
            const loginRes = await api.post("/auth/login", {
              email: email.trim(),
              password,
            });
            const { token, user: loggedUser, workspace: ws, workspaces } =
              loginRes.data?.data || loginRes.data;
            currentToken = token;
            localStorage.setItem("token", token);
            localStorage.setItem("user", JSON.stringify(loggedUser));
            setAuth({
              token,
              user: loggedUser,
              workspace: ws,
              workspaces: workspaces || [],
            });
          } else {
            throw regErr;
          }
        }
      }

      // Step B: Submit Join Request for this company.
      // Every signup (QR / invite link) creates a PENDING request — the Owner
      // must approve before the employee can access their dashboard.
      const inviteRes = await api.post(`/workspaces/${slug}/join-requests`, {
        requestedCategory: department,
        note: "Staff registration via invite link — awaiting Owner approval",
        phone: mobile.trim(),
      });
      const inviteData = inviteRes?.data?.data || inviteRes?.data || {};

      // Save pending info locally for display
      localStorage.setItem(
        "flowmind_pending_approval",
        JSON.stringify({
          workspaceName: company?.name || "Company",
          requestedCategory: department,
        })
      );

      // Transition to Screen 4
      setIsSubmitted(true);
    } catch (err) {
      setFormError(
        err.response?.data?.message || err.message || "Failed to submit join request."
      );
    } finally {
      setSubmitting(false);
    }
  };

  // If loading company
  if (loadingCompany) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col items-center justify-center p-4 font-sans">
        <Loader2 className="w-8 h-8 text-accent-text animate-spin mb-3" />
        <p className="text-xs text-ink-secondary font-medium">Loading company portal...</p>
      </div>
    );
  }

  // If company not found
  if (companyError || !company) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col items-center justify-center p-4 font-sans">
        <div className="w-full max-w-md ab-card rounded-3xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl ab-status-danger flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-ink-text">Company Portal Not Found</h2>
          <p className="text-xs text-ink-secondary leading-relaxed">
            {companyError ||
              "This company workspace could not be verified. Please check the QR code or link."}
          </p>
          <div className="pt-2">
            <Link
              to="/"
              className="px-5 py-2.5 rounded-xl ab-btn-primary text-xs font-semibold inline-block"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isAlreadyMember = requestStatusData?.isMember;
  const isApproved =
    requestStatusData?.request?.status === "approved" || isAlreadyMember;

  // If user is already approved and active in this workspace
  if (isAuthenticated && isApproved) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col items-center justify-center p-4 sm:p-6 font-sans">
        <div className="w-full max-w-md ab-card rounded-3xl p-8 space-y-6 text-center">
          <div className="flex justify-center mb-2">
            <BrandLogo size="lg" to="/" />
          </div>
          <div className="w-14 h-14 rounded-full ab-status-ok flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-ink-text tracking-tight">
              Access Approved!
            </h1>
            <p className="text-xs text-ink-secondary mt-2">
              You are an active employee of{" "}
              <strong className="text-accent-text">{company.name}</strong>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setWorkspace(company);
              navigate("/dashboard");
            }}
            className="w-full py-3.5 px-4 rounded-xl ab-btn-primary font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Go to Employee Dashboard</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  // SCREEN 4: REQUEST SUBMITTED
  if (isSubmitted) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col items-center justify-center p-4 sm:p-6 font-sans">
        <div className="w-full max-w-md ab-card rounded-3xl p-8 space-y-6 text-center">
          {/* Logo */}
          <div className="flex justify-center mb-4">
            <BrandLogo size="lg" to="/" />
          </div>

          {/* Clock Pending Badge (Screen 4 visual) */}
          <div className="w-16 h-16 rounded-full bg-accentSoft border-2 border-accentBorder text-accent-text flex items-center justify-center mx-auto shadow-inner">
            <Clock className="w-8 h-8 stroke-[2.2]" />
          </div>

          {/* Heading & Subtitle */}
          <div className="space-y-2">
            <h1 className="text-2xl font-extrabold text-ink-text tracking-tight">
              Join Request Submitted
            </h1>
            <p className="text-xs text-ink-secondary leading-relaxed px-2">
              Your request to join{" "}
              <strong className="text-ink-text">{company.name}</strong> has been
              sent. You will be notified via email once the owner approves your
              request.
            </p>
          </div>

          {/* Go to Approval Status (no login until Owner accepts) */}
          <div className="pt-2 space-y-3">
            <Link
              to="/approval-pending"
              className="w-full py-3 px-4 rounded-xl ab-btn-primary font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer text-center"
            >
              <span>Check Approval Status</span>
              <ArrowRight className="w-4 h-4" />
            </Link>

            <button
              type="button"
              onClick={fetchMyStatus}
              disabled={loadingStatus}
              className="w-full py-2.5 px-4 rounded-xl ab-btn-secondary text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCw
                className={`w-3.5 h-3.5 ${loadingStatus ? "animate-spin" : ""}`}
              />
              <span>{loadingStatus ? "Checking..." : "Check Approval Status"}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // SCREEN 3: JOIN COMPANY PAGE
  return (
    <div className="min-h-screen bg-canvas flex flex-col items-center justify-center p-4 sm:p-6 font-sans">
      <div className="w-full max-w-md ab-card rounded-3xl p-8 space-y-6">
        {/* Logo & Header */}
        <div className="text-center space-y-2">
          <div className="flex justify-center mb-3">
            <BrandLogo size="lg" to="/" />
          </div>

          <h1 className="text-2xl font-extrabold text-ink-text tracking-tight">
            Join {company.name}
          </h1>
          <p className="text-xs text-ink-secondary font-medium">
            You are joining as an employee.
          </p>
        </div>

        {/* Error Alert */}
        {formError && (
          <div className="p-3 rounded-xl ab-status-danger text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {/* Form Fields: Full Name, Email, Password, Confirm Password */}
        <form onSubmit={handleSendJoinRequest} className="space-y-4">
          {/* Full Name */}
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Full Name
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-muted">
                <User className="w-4 h-4" />
              </div>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Amit Kumar"
                className="w-full pl-10 pr-3.5 py-2.5 bg-canvas border border-border rounded-xl text-xs text-ink-text placeholder:text-ink-muted focus:outline-none focus:border-accent transition-all"
                required
              />
            </div>
          </div>

          {/* Work / Department */}
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Work / Department
            </label>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-canvas border border-border rounded-xl text-xs text-ink-text focus:outline-none focus:border-accent transition-all"
            >
              <option value="Sales">Sales</option>
              <option value="Support">Support</option>
              <option value="Delivery">Delivery</option>
              <option value="General">General</option>
            </select>
          </div>

          {/* Mobile Number */}
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Mobile Number
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-muted">
                <Phone className="w-4 h-4" />
              </div>
              <input
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full pl-10 pr-3.5 py-2.5 bg-canvas border border-border rounded-xl text-xs text-ink-text placeholder:text-ink-muted focus:outline-none focus:border-accent transition-all"
                required
              />
            </div>
          </div>

          {/* Email Address */}
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-muted">
                <Mail className="w-4 h-4" />
              </div>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="amit@example.com"
                className="w-full pl-10 pr-3.5 py-2.5 bg-canvas border border-border rounded-xl text-xs text-ink-text placeholder:text-ink-muted focus:outline-none focus:border-accent transition-all"
                required
              />
            </div>
          </div>

          {/* Password */}
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Password
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-muted">
                <Lock className="w-4 h-4" />
              </div>
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-10 py-2.5 bg-canvas border border-border rounded-xl text-xs text-ink-text placeholder:text-ink-muted focus:outline-none focus:border-accent transition-all"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-ink-muted hover:text-ink-text cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Confirm Password */}
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Confirm Password
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-muted">
                <Lock className="w-4 h-4" />
              </div>
              <input
                type={showConfirmPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-10 py-2.5 bg-canvas border border-border rounded-xl text-xs text-ink-text placeholder:text-ink-muted focus:outline-none focus:border-accent transition-all"
                required
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-ink-muted hover:text-ink-text cursor-pointer"
              >
                {showConfirmPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Primary Submit Button: Send Join Request -> */}
          <button
            type="submit"
            disabled={submitting}
            className="w-full mt-2 py-3 px-4 rounded-xl ab-btn-primary font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Sending Request...</span>
              </>
            ) : (
              <>
                <span>Send Join Request</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Footer: Already have an account? Login */}
        <div className="pt-2 text-center text-xs text-ink-secondary">
          Already have an account?{" "}
          <Link
            to="/login"
            className="text-accent-text hover:text-accent font-bold hover:underline transition-colors"
          >
            Login
          </Link>
        </div>
      </div>
    </div>
  );
};
export default CompanyJoinPage;
