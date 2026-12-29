import React, { useState } from "react";
import { Link } from "react-router-dom";
import { authApi } from "../auth.api.js";
import { Mail, CheckCircle2, ArrowLeft, Loader2 } from "lucide-react";
import { BrandLogo } from "../../../components/common/BrandLogo.jsx";

export const ForgotPasswordPage = () => {
  const [email, setEmail] = useState("");
  const [isSent, setIsSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await authApi.forgotPassword(email);
      setIsSent(true);
    } catch {
      setIsSent(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto w-full ab-card p-8 sm:p-10 rounded-3xl text-ink-text relative overflow-hidden">
      {/* Decorative Top Accent Bar */}
      <div className="absolute top-0 left-0 right-0 h-1 ab-brand-grad" />

      <div className="text-center mb-6">
        <div className="flex justify-center mb-3">
          <BrandLogo size="md" to="/" />
        </div>
        <h2 className="text-2xl font-bold text-ink-text tracking-tight">
          Reset password
        </h2>
        <p className="text-xs text-ink-secondary mt-1">
          Enter your registered email and we&apos;ll send recovery instructions
        </p>
      </div>

      {isSent ? (
        <div className="text-center py-4 space-y-4">
          <div className="w-12 h-12 rounded-full ab-status-ok flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-ink-text">Check your email</h3>
          <p className="text-xs text-ink-secondary leading-relaxed">
            If an account exists for{" "}
            <span className="font-semibold text-ink-text">{email}</span>, you
            will receive a reset link shortly.
          </p>
          <Link
            to="/login"
            className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 ab-btn-secondary font-semibold text-xs rounded-xl transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Login</span>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
              <input
                type="email"
                placeholder="name@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-9 pr-3.5 py-2.5 bg-canvas border border-border rounded-xl text-xs text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent transition-all"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 px-4 ab-btn-primary font-bold rounded-xl text-xs sm:text-sm hover:-translate-y-0.5 active:translate-y-0 transition-all flex items-center justify-center gap-2 disabled:opacity-70"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Sending Instructions...</span>
              </>
            ) : (
              <span>Send Reset Link</span>
            )}
          </button>

          <div className="text-center pt-2">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary hover:text-accent-text transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Login</span>
            </Link>
          </div>
        </form>
      )}
    </div>
  );
};

export default ForgotPasswordPage;
