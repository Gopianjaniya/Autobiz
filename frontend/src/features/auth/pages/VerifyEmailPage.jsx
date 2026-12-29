import React from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, ArrowRight } from "lucide-react";
import { BrandLogo } from "../../../components/common/BrandLogo.jsx";

export const VerifyEmailPage = () => {
  return (
    <div className="max-w-md mx-auto w-full ab-card p-8 sm:p-10 rounded-3xl text-ink-text text-center">
      <div className="flex justify-center mb-4">
        <BrandLogo size="lg" to="/" />
      </div>

      <div className="w-14 h-14 rounded-full ab-status-ok flex items-center justify-center mx-auto mb-4">
        <CheckCircle2 className="w-8 h-8" />
      </div>

      <h2 className="text-2xl font-bold text-ink-text mb-2">Email Verified!</h2>
      <p className="text-xs text-ink-secondary mb-6 leading-relaxed">
        Your email address has been successfully verified. You now have full
        access to AutoBiz.
      </p>

      <Link
        to="/dashboard"
        className="inline-flex items-center justify-center gap-2 w-full py-3 px-4 ab-btn-primary font-semibold text-xs rounded-xl transition-all"
      >
        <span>Go to Dashboard</span>
        <ArrowRight className="w-4 h-4" />
      </Link>
    </div>
  );
};
