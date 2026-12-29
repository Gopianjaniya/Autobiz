import React, { useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { authApi } from "../auth.api.js";
import { Lock, CheckCircle2, Loader2, ArrowLeft } from "lucide-react";
import { formatError } from "../../../utils/formatError.js";
import { BrandLogo } from "../../../components/common/BrandLogo.jsx";

export const ResetPasswordPage = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [isDone, setIsDone] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await authApi.resetPassword(token, password);
      setIsDone(true);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto w-full ab-card p-8 sm:p-10 rounded-3xl text-ink-text">
      <div className="text-center mb-6">
        <div className="flex justify-center mb-4">
          <BrandLogo size="lg" to="/" />
        </div>
        <h2 className="text-2xl font-bold text-ink-text">Create new password</h2>
        <p className="text-xs text-ink-secondary mt-1">
          Your new password must be at least 6 characters
        </p>
      </div>

      {isDone ? (
        <div className="text-center py-4 space-y-4">
          <div className="w-12 h-12 rounded-full ab-status-ok flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-ink-text">Password Updated</h3>
          <p className="text-xs text-ink-secondary leading-relaxed">
            Your password has been changed successfully. You can now log in.
          </p>
          <Link
            to="/login"
            className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 ab-btn-primary font-semibold text-xs rounded-xl transition-all"
          >
            <span>Proceed to Login</span>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded-xl ab-status-danger text-xs">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
              New Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
              <input
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-9 pr-3.5 py-2.5 bg-canvas border border-border rounded-xl text-xs text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Confirm Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
              <input
                type="password"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full pl-9 pr-3.5 py-2.5 bg-canvas border border-border rounded-xl text-xs text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 ab-btn-primary font-semibold rounded-xl text-xs transition-all flex items-center justify-center gap-2 disabled:opacity-70 mt-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Updating Password...</span>
              </>
            ) : (
              <span>Reset Password</span>
            )}
          </button>

          <div className="text-center pt-2">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary hover:text-ink-text transition-colors"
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
