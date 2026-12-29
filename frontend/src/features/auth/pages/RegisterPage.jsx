import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useRegister } from "../auth.hooks.js";
import { validateRegister } from "../auth.schema.js";
import { formatError } from "../../../utils/formatError.js";
import { Check, Loader2 } from "lucide-react";
import { useAuthStore } from "../../../store/authStore.js";
import { BrandLogo } from "../../../components/common/BrandLogo.jsx";

export const RegisterPage = () => {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
  });
  const [agreed, setAgreed] = useState(true);
  const [errors, setErrors] = useState({});
  const registerMutation = useRegister();
  const { setAuth } = useAuthStore();
  const navigate = useNavigate();

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!agreed) {
      setErrors({ agreed: "Please agree to the Terms & Privacy Policy" });
      return;
    }
    const validationErrors = validateRegister(formData);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    setErrors({});
    registerMutation.mutate(formData);
  };

  const handleSocialAuth = (provider) => {
    const demoEmail = `user.${provider.toLowerCase()}@autobiz.ai`;
    setAuth({
      token: "demo_token_" + provider + "_" + Date.now(),
      user: {
        name: `${provider} User`,
        email: demoEmail,
        role: "admin",
      },
      workspace: { id: "ws_demo", name: `${provider} Workspace` },
    });
    navigate("/onboarding");
  };

  const benefits = [
    "No credit card required",
    "14-day free trial",
    "Easy setup in minutes",
    "Cancel anytime",
  ];

  return (
    <div className="w-full ab-card overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[580px]">
      {/* Left Hero Panel */}
      <div className="md:col-span-5 bg-side p-8 sm:p-10 text-ink-text flex flex-col justify-between border-b md:border-b-0 md:border-r border-border">
        <div>
          {/* Logo */}
          <div className="mb-10">
            <BrandLogo size="lg" to="/" />
          </div>

          {/* Heading */}
          <h2 className="text-2xl font-semibold leading-snug text-ink-text mb-8 tracking-tight">
            One storefront, routed enquiries, and team WhatsApp in one workspace
          </h2>

          {/* Value Props */}
          <div className="space-y-3.5">
            {benefits.map((benefit, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="w-5 h-5 rounded-full bg-accentSoft border border-accentBorder flex items-center justify-center text-accent-text shrink-0">
                  <Check className="w-3 h-3" strokeWidth={2} />
                </div>
                <span className="text-xs sm:text-sm text-ink-secondary">
                  {benefit}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom subtle footer */}
        <div className="pt-8 border-t border-border mt-8">
          <p className="text-xs text-ink-muted">
            Department-scoped role isolation built in
          </p>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="md:col-span-7 bg-surface p-8 sm:p-10 flex flex-col justify-center text-ink-text">
        <div className="max-w-md w-full mx-auto">
          {/* Title */}
          <div className="mb-6">
            <h1 className="text-xl font-semibold text-ink-text tracking-tight">
              Create your account
            </h1>
            <p className="text-xs text-ink-secondary mt-1">
              Set up your shop catalog and staff queues as a business owner.
            </p>
          </div>

          {import.meta.env.DEV && (
            <>
              {/* Social Sign In Buttons (Dev Demo Only — hidden in production builds) */}
              <div className="space-y-2.5 mb-5">
                <button
                  type="button"
                  onClick={() => handleSocialAuth("Google")}
                  className="w-full flex items-center justify-center gap-3 py-2.5 px-4 ab-btn-secondary rounded-xl text-xs font-semibold transition-colors"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSocialAuth("GitHub")}
                  className="w-full flex items-center justify-center gap-3 py-2.5 px-4 ab-btn-secondary rounded-xl text-xs font-semibold transition-colors"
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                    />
                  </svg>
                  <span>Continue with GitHub</span>
                </button>
              </div>

              {/* OR Divider */}
              <div className="relative flex items-center justify-center my-4">
                <div className="border-t border-border w-full" />
                <span className="bg-surface px-3 text-[11px] font-semibold text-ink-muted uppercase tracking-wider absolute">
                  OR
                </span>
              </div>
            </>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {registerMutation.isError && (
              <div className="p-3 rounded-xl ab-status-danger text-xs">
                {formatError(registerMutation.error)}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1">
                Full Name
              </label>
              <input
                type="text"
                placeholder="Enter your name"
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-canvas border border-border rounded-xl text-xs text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent transition-all"
                required
              />
              {errors.name && (
                <span className="text-[11px] text-status-danger mt-1 block">
                  {errors.name}
                </span>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1">
                Work Email
              </label>
              <input
                type="email"
                placeholder="name@company.com"
                value={formData.email}
                onChange={(e) =>
                  setFormData({ ...formData, email: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-canvas border border-border rounded-xl text-xs text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent transition-all"
                required
              />
              {errors.email && (
                <span className="text-[11px] text-status-danger mt-1 block">
                  {errors.email}
                </span>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1">
                Password
              </label>
              <input
                type="password"
                placeholder="••••••••"
                value={formData.password}
                onChange={(e) =>
                  setFormData({ ...formData, password: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-canvas border border-border rounded-xl text-xs text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent transition-all"
                required
              />
              {errors.password && (
                <span className="text-[11px] text-status-danger mt-1 block">
                  {errors.password}
                </span>
              )}
            </div>

            {/* Terms checkbox */}
            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="terms"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="w-4 h-4 rounded border-border bg-canvas accent-[var(--acc)] cursor-pointer"
              />
              <label
                htmlFor="terms"
                className="text-xs text-ink-secondary cursor-pointer select-none"
              >
                I agree to the{" "}
                <a
                  href="#"
                  className="text-accent-text hover:underline font-medium"
                >
                  Terms &amp; Privacy Policy
                </a>
              </label>
            </div>
            {errors.agreed && (
              <span className="text-[11px] text-status-danger block">
                {errors.agreed}
              </span>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={registerMutation.isPending}
              className="w-full py-3 px-4 ab-btn-primary font-semibold rounded-lg text-xs sm:text-sm flex items-center justify-center gap-2 disabled:opacity-70 mt-2"
            >
              {registerMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Creating account...</span>
                </>
              ) : (
                <span>Create account</span>
              )}
            </button>
          </form>

          {/* Footer Link */}
          <div className="text-center text-xs text-ink-secondary mt-6 space-y-2">
            <p>
              Already have an account?{" "}
              <Link
                to="/login"
                className="text-accent-text hover:text-accent font-medium transition-colors"
              >
                Sign in
              </Link>
            </p>
            <p className="text-[11px] text-ink-muted">
              Invited employee?{" "}
              <Link
                to="/employee/join"
                className="text-accent-text hover:underline font-medium"
              >
                Join via invitation link
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RegisterPage;
