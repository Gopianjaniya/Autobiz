import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useRegister } from "../auth.hooks.js";
import { validateRegister } from "../auth.schema.js";
import { formatError } from "../../../utils/formatError.js";
import { Check, Loader2 } from "lucide-react";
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
