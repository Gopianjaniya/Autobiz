import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useLogin } from "../auth.hooks.js";
import { validateLogin } from "../auth.schema.js";
import { formatError } from "../../../utils/formatError.js";
import { BrandLogo } from "../../../components/common/BrandLogo.jsx";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Loader2,
  AlertCircle,
} from "lucide-react";

export const LoginPage = () => {
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});

  const loginMutation = useLogin();

  const handleSubmit = (e) => {
    e.preventDefault();
    const validationErrors = validateLogin(formData);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    setErrors({});
    loginMutation.mutate(formData);
  };

  return (
    <div className="w-full max-w-md mx-auto">
      <div className="ab-card p-8 sm:p-10 space-y-6 relative overflow-hidden">
        {/* Top: Logo & Headings */}
        <div className="text-center space-y-2">
          <div className="flex justify-center mb-2">
            <BrandLogo size="lg" to="/" />
          </div>

          <h1 className="text-xl font-semibold text-ink-text tracking-tight">
            Sign in to AutoBiz
          </h1>
          <p className="text-xs sm:text-sm text-ink-secondary">
            Access your workspace and customer queues
          </p>
        </div>

        {/* Error Alert */}
        {loginMutation.isError && (
          <div className="p-3.5 rounded-xl ab-status-danger text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{formatError(loginMutation.error)}</span>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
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
                placeholder="rahul@example.com"
                value={formData.email}
                onChange={(e) =>
                  setFormData({ ...formData, email: e.target.value })
                }
                className="w-full pl-10 pr-3.5 py-2.5 bg-canvas border border-border rounded-lg text-xs text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent transition-colors"
                required
              />
            </div>
            {errors.email && (
              <span className="text-[11px] text-status-danger mt-1 block">
                {errors.email}
              </span>
            )}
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
                placeholder="••••••••"
                value={formData.password}
                onChange={(e) =>
                  setFormData({ ...formData, password: e.target.value })
                }
                className="w-full pl-10 pr-10 py-2.5 bg-canvas border border-border rounded-lg text-xs text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent transition-colors"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-ink-muted hover:text-ink-text cursor-pointer transition-colors"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            {errors.password && (
              <span className="text-[11px] text-status-danger mt-1 block">
                {errors.password}
              </span>
            )}
          </div>

          {/* Remember Me & Forgot Password Row */}
          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded border-border bg-canvas accent-[var(--acc)] cursor-pointer"
              />
              <span className="text-xs font-medium text-ink-secondary hover:text-ink-text transition-colors">
                Remember me
              </span>
            </label>

            <Link
              to="/forgot-password"
              className="text-xs font-medium text-accent-text hover:text-accent transition-colors"
            >
              Forgot password?
            </Link>
          </div>

          {/* Login Button */}
          <button
            type="submit"
            disabled={loginMutation.isPending}
            className="w-full py-3 px-4 ab-btn-primary font-semibold rounded-lg text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 mt-2"
          >
            {loginMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Signing in...</span>
              </>
            ) : (
              <>
                <span>Sign in</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </>
            )}
          </button>
        </form>

        {/* OR Divider */}
        <div className="relative flex items-center justify-center my-3">
          <div className="border-t border-border w-full" />
          <span className="bg-surface px-3 text-[11px] font-medium text-ink-muted absolute">
            or
          </span>
        </div>

        {/* Sign Up as Business Owner Button */}
        <div>
          <Link
            to="/register"
            className="w-full py-2.5 px-4 ab-btn-secondary rounded-lg text-xs sm:text-sm font-medium transition-colors flex items-center justify-center gap-1.5 text-center"
          >
            <span>Create business account</span>
          </Link>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
