import React, { useState } from "react";
import { Check, CheckCheck, MessageCircle, ArrowDownRight, UserCheck, Package } from "lucide-react";

const SCENARIOS = [
  {
    id: "sales",
    tab: "Sales enquiry",
    customer: "Rahul Sharma",
    phone: "+91 98260 44120",
    time: "11:42",
    product: "Voltas 1.5 Ton 5-Star AC",
    price: "₹38,499",
    message: "Need final price with copper pipe installation in Vijay Nagar.",
    department: "Sales",
    deptCls: "bg-accentSoft text-accent-text border-accentBorder",
    staff: "Rohan Sharma",
    reply: "Hi Rahul, final price with standard installation is ₹38,499. Can we book tomorrow 11 AM?",
    routeTime: "1.8s",
  },
  {
    id: "delivery",
    tab: "Delivery update",
    customer: "Sunita Jain",
    phone: "+91 94250 77889",
    time: "14:15",
    product: "Samsung 253L Refrigerator",
    price: "₹26,990",
    message: "When will my fridge reach Palasia? Order was confirmed yesterday.",
    department: "Delivery",
    deptCls: "ab-status-warn",
    staff: "Vijay Verma",
    reply: "Hi Sunita, your delivery van left our godown and reaches Palasia between 4:00 and 5:00 PM.",
    routeTime: "1.4s",
  },
  {
    id: "support",
    tab: "Service request",
    customer: "Rajesh Chouhan",
    phone: "+91 90090 55667",
    time: "17:08",
    product: "AC Gas Refill & Servicing",
    price: "₹1,499",
    message: "Cooling has dropped since morning. Please send a technician.",
    department: "Support",
    deptCls: "ab-status-info",
    staff: "Aman Joshi",
    reply: "Hi Rajesh, technician visit is scheduled for 10:30 AM tomorrow. You will get an alert on arrival.",
    routeTime: "1.6s",
  },
];

export const HeroDispatchPreview = () => {
  const [activeId, setActiveId] = useState("sales");
  const current = SCENARIOS.find((s) => s.id === activeId) || SCENARIOS[0];

  return (
    <div className="w-full ab-card overflow-hidden">
      {/* Window header + scenario switcher */}
      <div className="px-4 py-3 border-b border-border bg-side flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-ink-secondary font-medium">
          <span className="w-2 h-2 rounded-full bg-status-ok" />
          <span>Sharma Electronics · Live dispatch</span>
        </div>
        <div className="flex items-center gap-1 bg-elevated p-1 rounded-lg border border-border">
          {SCENARIOS.map((s) => {
            const active = s.id === activeId;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setActiveId(s.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors duration-150 ${
                  active
                    ? "bg-surface text-ink-text shadow-2xs"
                    : "text-ink-muted hover:text-ink-secondary"
                }`}
              >
                {s.tab}
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive workflow body */}
      <div className="p-4 sm:p-5 space-y-4">
        {/* Product & Incoming customer message */}
        <div className="rounded-xl bg-elevated/60 border border-border p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-border">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-surface border border-border flex items-center justify-center text-ink-secondary shrink-0">
                <Package className="w-4 h-4" strokeWidth={1.5} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-ink-text truncate">{current.product}</p>
                <p className="text-[11px] text-ink-muted">Storefront enquiry</p>
              </div>
            </div>
            <span className="text-xs font-semibold font-mono tabular text-accent-text shrink-0">
              {current.price}
            </span>
          </div>

          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-ink-text">{current.customer}</span>
                <span className="text-[11px] font-mono tabular text-ink-muted">{current.phone}</span>
              </div>
              <p className="text-xs text-ink-secondary mt-1 leading-relaxed">
                “{current.message}”
              </p>
            </div>
            <span className="text-[10px] font-mono tabular text-ink-muted shrink-0">{current.time}</span>
          </div>
        </div>

        {/* Routing step */}
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-elevated/40 border border-border text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <ArrowDownRight className="w-4 h-4 text-accent-text shrink-0" strokeWidth={1.5} />
            <span className="text-ink-secondary">Routed to</span>
            <span className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${current.deptCls}`}>
              {current.department}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-ink-secondary shrink-0">
            <UserCheck className="w-3.5 h-3.5 text-accent-text" strokeWidth={1.5} />
            <span>{current.staff}</span>
            <span className="text-ink-muted font-mono tabular">· {current.routeTime}</span>
          </div>
        </div>

        {/* Official shop WhatsApp reply */}
        <div className="rounded-lg bg-accentSoft border border-accentBorder p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-medium text-accent-text">
              <MessageCircle className="w-3.5 h-3.5" strokeWidth={1.5} />
              Shop WhatsApp · {current.staff}
            </span>
            <span className="inline-flex items-center gap-1 text-status-ok">
              <CheckCheck className="w-3.5 h-3.5" strokeWidth={1.5} />
              Delivered
            </span>
          </div>
          <p className="text-xs text-ink-text leading-relaxed">
            {current.reply}
          </p>
          <div className="flex items-center justify-between pt-1 text-[10px] text-ink-muted">
            <span>Sent from single official shop number</span>
            <span className="inline-flex items-center gap-1 text-status-ok">
              <Check className="w-3 h-3" strokeWidth={1.5} />
              Isolated from other departments
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
