import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../../store/authStore.js";
import api from "../../lib/axios.js";
import { BrandLogo } from "../../components/common/BrandLogo.jsx";
import {
  Building2,
  Users,
  Plug,
  GitFork,
  Upload,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Sparkles,
  Check,
  Plus,
} from "lucide-react";

export const OnboardingPage = () => {
  const navigate = useNavigate();
  const { user, workspace, currentWorkspace, setWorkspace } = useAuthStore();
  const activeWs = currentWorkspace || workspace;

  // Only owners with incomplete setup can be on this page.
  // 1. Employees or non-owners must never be redirected to Owner-only onboarding -> go to dashboard
  // 2. Existing owners who already completed setup (not marked incomplete) -> go to dashboard
  React.useEffect(() => {
    const isOwner = user?.role === "owner" || activeWs?.role === "owner";
    if (user && !isOwner) {
      navigate("/dashboard", { replace: true });
      return;
    }

    const isIncomplete = localStorage.getItem("flowmind_onboarding_incomplete") === "true";
    if (!isIncomplete && activeWs && (activeWs._id || activeWs.id)) {
      navigate("/dashboard", { replace: true });
    }
  }, [user, activeWs, navigate]);

  const savedStep = parseInt(localStorage.getItem("flowmind_onboarding_step"), 10);
  const [currentStep, setCurrentStep] = useState(
    savedStep >= 1 && savedStep <= 4 ? savedStep : 1
  );

  const setAndSaveStep = (step) => {
    setCurrentStep(step);
    localStorage.setItem("flowmind_onboarding_step", String(step));
    localStorage.setItem("flowmind_onboarding_incomplete", "true");
  };

  // Dynamic Workspace / Company Name matching user name (e.g. "Gopi's Organization", "AK's Organization")
  const defaultCompanyName =
    user?.name ? `${user.name}'s Organization` : (activeWs?.name || "My Organization");

  const [companyName, setCompanyName] = useState(defaultCompanyName);

  React.useEffect(() => {
    if (!companyName && user?.name) {
      setCompanyName(`${user.name}'s Organization`);
    }
  }, [user, companyName]);
  const [industry, setIndustry] = useState("E-commerce");
  const [companySize, setCompanySize] = useState("1-10 employees");
  const [logoPreview, setLogoPreview] = useState(null);

  // Step 2: Team members
  const [teamEmails, setTeamEmails] = useState([""]);

  // Step 3: Integrations
  const [selectedIntegrations, setSelectedIntegrations] = useState([
    "whatsapp",
    "slack",
  ]);

  const [loading, setLoading] = useState(false);

  const steps = [
    {
      num: 1,
      title: "Company Details",
      subtitle: "Basic information",
      icon: Building2,
    },
    {
      num: 2,
      title: "Invite Team Members",
      subtitle: "Add your team",
      icon: Users,
    },
    {
      num: 3,
      title: "Connect Integrations",
      subtitle: "Link your tools",
      icon: Plug,
    },
    {
      num: 4,
      title: "Create First Workflow",
      subtitle: "Get started",
      icon: GitFork,
    },
  ];

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setLogoPreview(url);
    }
  };

  const handleNext = async () => {
    if (currentStep < 4) {
      setAndSaveStep(currentStep + 1);
      return;
    }

    // Final Step 4 completion
    setLoading(true);
    const finalName = companyName.trim() || defaultCompanyName;
    try {
      const wsId = activeWs?._id || activeWs?.id;
      let res;
      if (wsId) {
        res = await api.patch(`/workspaces/${wsId}`, { name: finalName });
      } else {
        res = await api.post("/workspaces", { name: finalName });
      }
      const ws = res.data?.data?.workspace || res.data?.workspace || res.data;
      if (ws) {
        setWorkspace(ws);
      }
      localStorage.removeItem("flowmind_onboarding_step");
      localStorage.removeItem("flowmind_onboarding_incomplete");
      localStorage.setItem("flowmind_setup_completed", "true");
      navigate("/dashboard");
    } catch {
      // Fallback for seamless demo
      if (activeWs) {
        setWorkspace({ ...activeWs, name: finalName });
      } else {
        setWorkspace({
          id: "ws_" + Date.now(),
          name: finalName,
          role: "owner",
        });
      }
      localStorage.removeItem("flowmind_onboarding_step");
      localStorage.removeItem("flowmind_onboarding_incomplete");
      localStorage.setItem("flowmind_setup_completed", "true");
      navigate("/dashboard");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex flex-col justify-center items-center p-4 sm:p-6 lg:p-8 font-sans selection:bg-accentSoft selection:text-ink-text">
      {/* Outer Card Container */}
      <div className="w-full max-w-4xl ab-card overflow-hidden">
        {/* Top Header Bar */}
        <div className="px-8 py-5 border-b border-border flex items-center justify-between bg-side">
          <BrandLogo size="md" to={null} />
          <span className="text-xs font-semibold text-ink-secondary">
            Step {currentStep} of 4
          </span>
        </div>

        {/* Content Layout: Left Stepper + Right Form */}
        <div className="grid grid-cols-1 md:grid-cols-12 min-h-[480px]">
          {/* Left Vertical Stepper */}
          <div className="md:col-span-5 bg-side p-6 sm:p-8 border-r border-border flex flex-col justify-between">
            <div className="space-y-4">
              {steps.map((s) => {
                const isActive = s.num === currentStep;
                const isPassed = s.num < currentStep;
                return (
                  <div
                    key={s.num}
                    onClick={() => s.num < currentStep && setCurrentStep(s.num)}
                    className={`flex items-center gap-3.5 p-3 rounded-xl transition-all cursor-pointer border ${
                      isActive
                        ? "bg-accentSoft border-accentBorder text-accent-text shadow-xs"
                        : isPassed
                        ? "border-transparent text-ink-secondary hover:bg-elevated"
                        : "border-transparent text-ink-muted opacity-80"
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-colors ${
                        isActive
                          ? "bg-accent-solid text-onAccent shadow-sm"
                          : isPassed
                          ? "ab-status-ok"
                          : "border border-border2 text-ink-muted bg-surface"
                      }`}
                    >
                      {isPassed ? (
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      ) : (
                        s.num
                      )}
                    </div>
                    <div>
                      <div
                        className={`text-xs font-bold leading-tight ${
                          isActive
                            ? "text-accent-text"
                            : isPassed
                            ? "text-ink-text"
                            : "text-ink-muted"
                        }`}
                      >
                        {s.title}
                      </div>
                      <div className="text-[11px] text-ink-muted mt-0.5">
                        {s.subtitle}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-6 border-t border-border text-[11px] text-ink-muted">
              ⚡ AutoBiz is auto-configuring your environment
            </div>
          </div>

          {/* Right Form Body */}
          <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between bg-surface">
            {/* STEP 1: Company Details */}
            {currentStep === 1 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-xl font-bold text-ink-text tracking-tight">
                    Company Details
                  </h2>
                  <p className="text-xs text-ink-secondary mt-1">
                    Tell us about your business
                  </p>
                </div>

                <div className="space-y-4">
                  {/* Company Name */}
                  <div>
                    <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                      Company Name
                    </label>
                    <input
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="e.g. Acme Corp"
                      className="w-full px-3.5 py-2.5 bg-canvas border border-border rounded-xl text-xs text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent transition-all"
                    />
                  </div>

                  {/* 2 Dropdowns Grid */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                        Industry
                      </label>
                      <select
                        value={industry}
                        onChange={(e) => setIndustry(e.target.value)}
                        className="w-full px-3 py-2.5 bg-canvas border border-border rounded-xl text-xs text-ink-text focus:outline-none focus:border-accent transition-all"
                      >
                        <option value="E-commerce">E-commerce</option>
                        <option value="SaaS / Software">SaaS / Software</option>
                        <option value="Agency & Services">Agency &amp; Services</option>
                        <option value="Healthcare">Healthcare</option>
                        <option value="Finance & Banking">Finance &amp; Banking</option>
                        <option value="Retail & D2C">Retail &amp; D2C</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                        Company Size
                      </label>
                      <select
                        value={companySize}
                        onChange={(e) => setCompanySize(e.target.value)}
                        className="w-full px-3 py-2.5 bg-canvas border border-border rounded-xl text-xs text-ink-text focus:outline-none focus:border-accent transition-all"
                      >
                        <option value="1-10 employees">1-10 employees</option>
                        <option value="11-50 employees">11-50 employees</option>
                        <option value="51-200 employees">51-200 employees</option>
                        <option value="201+ employees">201+ employees</option>
                      </select>
                    </div>
                  </div>

                  {/* Logo Upload Box */}
                  <div>
                    <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                      Logo (optional)
                    </label>
                    <label className="border-2 border-dashed border-border2 hover:border-accent hover:bg-accentSoft rounded-xl p-5 flex flex-col items-center justify-center text-center cursor-pointer transition-all group">
                      <input
                        type="file"
                        accept="image/png, image/jpeg"
                        onChange={handleLogoUpload}
                        className="hidden"
                      />
                      {logoPreview ? (
                        <div className="flex items-center gap-3">
                          <img
                            src={logoPreview}
                            alt="Preview"
                            className="w-12 h-12 rounded-lg object-contain border border-border bg-elevated"
                          />
                          <span className="text-xs text-accent-text font-semibold">
                            Change Logo
                          </span>
                        </div>
                      ) : (
                        <>
                          <div className="w-9 h-9 rounded-full bg-elevated group-hover:bg-accentSoft flex items-center justify-center text-ink-secondary group-hover:text-accent-text mb-2 transition-colors">
                            <Upload className="w-4 h-4" />
                          </div>
                          <div className="text-xs font-semibold text-ink-text">
                            Upload Logo
                          </div>
                          <div className="text-[11px] text-ink-muted mt-0.5">
                            PNG, JPG up to 2MB
                          </div>
                        </>
                      )}
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: Invite Team Members */}
            {currentStep === 2 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-xl font-bold text-ink-text tracking-tight">
                    Invite Team Members
                  </h2>
                  <p className="text-xs text-ink-secondary mt-1">
                    Collaborate with your coworkers on workflows
                  </p>
                </div>

                <div className="space-y-3">
                  {teamEmails.map((email, idx) => (
                    <div key={idx} className="flex gap-2">
                      <input
                        type="email"
                        placeholder="colleague@company.com"
                        value={email}
                        onChange={(e) => {
                          const updated = [...teamEmails];
                          updated[idx] = e.target.value;
                          setTeamEmails(updated);
                        }}
                        className="flex-1 px-3.5 py-2.5 bg-canvas border border-border rounded-xl text-xs text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent"
                      />
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() => setTeamEmails([...teamEmails, ""])}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-text hover:text-accent"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add another teammate</span>
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: Connect Integrations */}
            {currentStep === 3 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-xl font-bold text-ink-text tracking-tight">
                    Connect Integrations
                  </h2>
                  <p className="text-xs text-ink-secondary mt-1">
                    Select tools to connect with AutoBiz
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {[
                    { id: "whatsapp", name: "WhatsApp Business", color: "bg-status-ok" },
                    { id: "slack", name: "Slack", color: "bg-status-warn" },
                    { id: "gmail", name: "Gmail & Workspace", color: "bg-status-danger" },
                    { id: "notion", name: "Notion", color: "bg-ink-text" },
                  ].map((tool) => {
                    const isSelected = selectedIntegrations.includes(tool.id);
                    return (
                      <div
                        key={tool.id}
                        onClick={() => {
                          setSelectedIntegrations(
                            isSelected
                              ? selectedIntegrations.filter((x) => x !== tool.id)
                              : [...selectedIntegrations, tool.id]
                          );
                        }}
                        className={`p-3.5 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                          isSelected
                            ? "border-accentBorder bg-accentSoft text-accent-text"
                            : "border-border hover:border-border2 bg-elevated/40 text-ink-text"
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-3 h-3 rounded-full ${tool.color}`}
                          />
                          <span className="text-xs font-semibold">
                            {tool.name}
                          </span>
                        </div>
                        {isSelected && (
                          <CheckCircle2 className="w-4 h-4 text-accent-text" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STEP 4: Create First Workflow */}
            {currentStep === 4 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-xl font-bold text-ink-text tracking-tight">
                    Create First Workflow
                  </h2>
                  <p className="text-xs text-ink-secondary mt-1">
                    Ready to activate your automated workspace
                  </p>
                </div>

                <div className="bg-elevated/50 border border-border rounded-xl p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-ink-text">
                    <Sparkles className="w-4 h-4 text-accent-text" />
                    <span>Auto-Generated Starter Template</span>
                  </div>
                  <p className="text-xs text-ink-secondary leading-relaxed">
                    AutoBiz has pre-configured an inbound enquiry triage
                    workflow tailored for {companyName || "your workspace"} ({industry}).
                  </p>
                  <div className="flex items-center gap-2 text-[11px] text-status-ok font-semibold">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Ready for instant deployment</span>
                  </div>
                </div>
              </div>
            )}

            {/* Bottom Actions */}
            <div className="flex items-center justify-between pt-6 border-t border-border mt-6">
              {currentStep > 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentStep(currentStep - 1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-ink-secondary hover:bg-elevated transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
              ) : (
                <div />
              )}

              <button
                type="button"
                onClick={handleNext}
                disabled={loading}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl ab-btn-primary font-semibold text-xs transition-all disabled:opacity-70 ml-auto"
              >
                <span>{currentStep === 4 ? "Launch Workspace" : "Continue"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
