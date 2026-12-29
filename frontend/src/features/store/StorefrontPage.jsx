import React, { useState, useEffect, useMemo } from "react";
import { useParams, useSearchParams, Link } from "react-router-dom";
import {
  Search,
  MapPin,
  MessageCircle,
  X,
  Package,
  CheckCircle2,
  Info,
  ArrowRight,
  Phone,
  Send,
  Store,
  Clock,
  Sparkles,
} from "lucide-react";
import { formatIndianWhatsAppNumber } from "../../utils/phoneUtils.js";
import { toProductThumbUrl } from "../../utils/cloudinaryUrl.js";
import { BrandLogo } from "../../components/common/BrandLogo.jsx";

// ---------- helpers ----------

const formatPrice = (price, currency = "INR") => {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(price || 0);
  } catch {
    return `₹${price || 0}`;
  }
};

// localStorage key for repeat-customer auto-fill
export const CUSTOMER_PROFILE_KEY = "flowmind_customer_profile";

const loadCustomerProfile = () => {
  try {
    const raw = localStorage.getItem(CUSTOMER_PROFILE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
};

const saveCustomerProfile = (customerName, customerPhone) => {
  try {
    if (customerName && customerPhone) {
      localStorage.setItem(
        CUSTOMER_PROFILE_KEY,
        JSON.stringify({ customerName, customerPhone })
      );
    }
  } catch {
    /* storage unavailable — ignore */
  }
};

const buildWaLink = (number, text) => {
  // Always route through the shared helper: 10-digit Indian numbers get 91 prefixed,
  // already-formatted +91 numbers are kept — fixes WhatsApp's
  // "missing a country code" error on wa.me links.
  const digits = formatIndianWhatsAppNumber(number);
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
};

const stockLabel = (status) =>
  status === "out_of_stock"
    ? { text: "Out of Stock", cls: "ab-status-danger" }
    : status === "preorder"
    ? { text: "Pre-order", cls: "ab-status-warn" }
    : { text: "In Stock", cls: "ab-status-ok" };

/** Updates <title> + OpenGraph meta tags for rich WhatsApp / IG / FB previews */
const applySeo = (org, productImage) => {
  if (!org) return;
  const title = `${org.name} — Product Catalog`;
  const description =
    org.tagline || `Browse ${org.name}'s catalog and enquire directly on WhatsApp.`;
  const image = org.logoUrl || productImage || "";

  document.title = title;
  const ensureMeta = (attr, key, content) => {
    if (!content) return;
    let el = document.head.querySelector(`meta[${attr}="${key}"]`);
    if (!el) {
      el = document.createElement("meta");
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute("content", content);
  };
  ensureMeta("property", "og:title", title);
  ensureMeta("property", "og:description", description);
  ensureMeta("property", "og:image", image);
  ensureMeta("property", "og:type", "website");
  ensureMeta("name", "twitter:card", image ? "summary_large_image" : "summary");
  ensureMeta("name", "twitter:title", title);
  ensureMeta("name", "twitter:description", description);
  ensureMeta("name", "twitter:image", image);
};

// ---------- Product Card ----------

const ProductCard = ({ product, onEnquire, onWhatsapp, highlighted = false }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const stock = stockLabel(product.stockStatus);
  const thumbUrl = toProductThumbUrl(product.imageUrl);

  return (
    <div className={`ab-card ab-card-hover overflow-hidden flex flex-col ${
      highlighted ? "border-accent ring-1 ring-accentSoft" : ""
    }`}>
      {/* Image */}
      <div className="relative aspect-[4/3] bg-elevated/50 border-b border-border overflow-hidden">
        {thumbUrl && !imgFailed ? (
          <img
            src={thumbUrl}
            alt={product.name}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-contain p-2"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-ink-muted">
            <Package className="w-9 h-9" strokeWidth={1.5} />
            <span className="text-[11px] font-medium">No image</span>
          </div>
        )}
        <span
          className={`absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-surface/90 ${stock.cls}`}
        >
          {stock.text}
        </span>
      </div>

      {/* Body */}
      <div className="p-4 flex flex-col flex-1 gap-2">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-semibold text-ink-text leading-snug line-clamp-2">
            {product.name}
          </h3>
          <span className="shrink-0 px-2 py-0.5 rounded-md text-[11px] font-medium text-ink-secondary bg-elevated border border-border">
            {product.category}
          </span>
        </div>
        <div className="text-lg font-semibold font-mono tabular text-accent-text">
          {formatPrice(product.price, product.currency)}
        </div>
        {product.description && (
          <p className="text-xs text-ink-secondary leading-relaxed line-clamp-2">
            {product.description}
          </p>
        )}

        {/* Dual Action Footer */}
        <div className="flex items-center gap-2 mt-auto pt-3">
          <button
            type="button"
            onClick={() => onEnquire(product)}
            disabled={product.stockStatus === "out_of_stock"}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg ab-btn-secondary text-xs font-medium transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span>Enquire now</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
          </button>
          <a
            href={onWhatsapp(product)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onWhatsapp(product, true)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg ab-btn-primary text-xs font-semibold"
          >
            <MessageCircle className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>WhatsApp</span>
          </a>
        </div>
      </div>
    </div>
  );
};

// ---------- Enquire Bottom Sheet ----------

const EnquireSheet = ({ product, org, onClose }) => {
  const waNumber = org?.whatsappNumber || "";
  const defaultMsg = `Hi, I am interested in ${product?.name}. Please share best price and availability.`;
  // Repeat-customer auto-fill: pre-fill Name & Phone from the customer's last visit
  const savedProfile = loadCustomerProfile();
  const [form, setForm] = useState({
    name: savedProfile?.customerName || "",
    phone: savedProfile?.customerPhone || "",
    message: defaultMsg,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(null);

  const update = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.name.trim() || !form.phone.trim()) {
      setError("Please enter your name and phone / WhatsApp number.");
      return;
    }
    setSubmitting(true);
    try {
      const { default: api } = await import("../../lib/axios.js");
      const res = await api.post(`/store/${org.slug}/enquiries`, {
        name: form.name,
        phone: form.phone,
        message: form.message,
        productId: product._id,
      });
      const data = res?.data?.data || res?.data || {};
      // Remember the customer so the next "Enquire Now" is pre-filled
      saveCustomerProfile(form.name.trim(), form.phone.trim());
      setSuccess({
        ...data,
        isDuplicate: Boolean(data.isDuplicate),
        serverMessage: res?.data?.message || "",
      });
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Failed to submit enquiry. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const continueOnWhatsApp = () => {
    const text = `Hello ${org?.name || ""}, I just submitted an enquiry for ${product?.name}. Please confirm availability.`;
    window.open(buildWaLink(waNumber || form.phone, text), "_blank", "noopener");
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-surface w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-border shadow-card max-h-[92vh] flex flex-col sheet-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Grab handle (mobile) */}
        <div className="sm:hidden pt-2.5 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-border2" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-3 pb-3 border-b border-border">
          <h3 className="text-base font-bold text-ink-text">Product Enquiry</h3>
          <button
            onClick={onClose}
            className="p-1.5 text-ink-secondary hover:text-ink-text rounded-lg hover:bg-elevated transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {success ? (
          /* Success / duplicate-notice state */
          <div className="p-6 flex flex-col items-center text-center gap-3 overflow-y-auto">
            <div
              className={`w-14 h-14 rounded-full flex items-center justify-center ${
                success.isDuplicate
                  ? "ab-status-info"
                  : "ab-status-ok"
              }`}
            >
              {success.isDuplicate ? (
                <Info className="w-7 h-7" />
              ) : (
                <CheckCircle2 className="w-7 h-7" />
              )}
            </div>
            <h4 className="text-base font-bold text-ink-text">
              {success.isDuplicate ? "Enquiry Already Active!" : "Enquiry Received!"}
            </h4>
            {success.isDuplicate ? (
              <p className="text-xs text-ink-secondary leading-relaxed max-w-xs">
                {success.serverMessage ||
                  "Your enquiry for this product is already active! Our team will contact you shortly."}{" "}
                Your new message was added to your existing enquiry —{" "}
                <span className="text-ink-text font-semibold">{product?.name}</span>.
              </p>
            ) : (
              <p className="text-xs text-ink-secondary leading-relaxed max-w-xs">
                Our team has been notified via AutoBiz and will contact you
                shortly with the best price and availability for{" "}
                <span className="text-ink-text font-semibold">{product?.name}</span>.
              </p>
            )}
            <div className="w-full space-y-2 pt-2">
              <button
                onClick={continueOnWhatsApp}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl ab-btn-primary text-sm font-bold transition-all"
              >
                <MessageCircle className="w-4 h-4 fill-current" />
                <span>Continue on WhatsApp</span>
              </button>
              <button
                onClick={onClose}
                className="w-full py-3 rounded-xl ab-btn-secondary text-sm font-semibold transition-all"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col overflow-y-auto">
            {/* Product summary */}
            <div className="flex items-center gap-3 px-5 py-4">
              <div className="w-16 h-16 rounded-xl bg-elevated border border-border overflow-hidden shrink-0 flex items-center justify-center">
                {product?.imageUrl ? (
                  <img
                    src={toProductThumbUrl(product.imageUrl)}
                    alt={product.name}
                    className="w-full h-full object-cover"
                    onError={(e) => (e.target.style.display = "none")}
                  />
                ) : (
                  <Package className="w-6 h-6 text-ink-muted" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-ink-text truncate">
                  {product?.name}
                </div>
                <div className="text-sm font-extrabold text-accent-text">
                  {formatPrice(product?.price, product?.currency)}
                </div>
              </div>
            </div>

            {/* Fields */}
            <div className="px-5 space-y-3.5 pb-2">
              {error && (
                <div className="px-3.5 py-2.5 rounded-xl ab-status-danger text-xs font-semibold">
                  {error}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                  Your name *
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={update("name")}
                  placeholder="e.g. Rahul Sharma"
                  className="w-full px-3.5 py-2.5 bg-canvas border border-border rounded-lg text-sm text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                  Phone / WhatsApp number *
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" strokeWidth={1.5} />
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={update("phone")}
                    placeholder="+91 98765 43210"
                    className="w-full pl-9 pr-3.5 py-2.5 bg-canvas border border-border rounded-lg text-sm font-mono tabular text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                  Message
                </label>
                <textarea
                  rows={3}
                  value={form.message}
                  onChange={update("message")}
                  className="w-full px-3.5 py-2.5 bg-canvas border border-border rounded-lg text-sm text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent resize-none"
                />
              </div>
            </div>

            {/* Submit */}
            <div className="px-5 pb-6 pt-4 mt-auto">
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-lg ab-btn-primary text-sm font-semibold disabled:opacity-50"
              >
                {submitting ? "Submitting..." : "Submit enquiry"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

// ---------- Quick Inquiry Bottom Sheet (single-product flow) ----------

const QuickInquirySheet = ({ product, org, orgSlug, onClose }) => {
  const savedProfile = loadCustomerProfile();
  const defaultMsg = `Hi, I am interested in this ${product?.name}. Please share delivery details.`;
  const [form, setForm] = useState({
    name: savedProfile?.customerName || "",
    phone: savedProfile?.customerPhone || "",
    message: defaultMsg,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const digits = String(form.phone || "").replace(/\D/g, "").replace(/^0+/, "");
    const phone10 = digits.startsWith("91") && digits.length === 12 ? digits.slice(2) : digits;
    if (!form.name.trim()) { setError("Please enter your name."); return; }
    if (!/^[6-9]\d{9}$/.test(phone10)) { setError("Enter a valid 10-digit Indian WhatsApp number."); return; }

    setSubmitting(true);
    const fullPhone = `91${phone10}`;
    const text = form.message.trim() || defaultMsg;
    try {
      const { default: api } = await import("../../lib/axios.js");
      // Save lead so it appears in the owner's Enquiries inbox + triggers AI auto-routing.
      await api.post(`/enquiries/public/${orgSlug}`, {
        customerName: form.name.trim(),
        customerPhone: fullPhone,
        productId: product._id,
        message: text,
      });
      saveCustomerProfile(form.name.trim(), fullPhone);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || "Could not save your inquiry. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end justify-center" onClick={onClose} role="dialog" aria-modal="true">
      <div className="bg-surface w-full max-w-md rounded-t-3xl border border-border max-h-[94vh] overflow-y-auto sheet-enter" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 bg-surface px-5 pt-4 pb-3 border-b border-border flex items-start justify-between gap-3 z-10">
          <div>
            <h3 className="text-base font-extrabold text-ink-text">Quick Inquiry for {product?.name}</h3>
            <p className="text-[11px] text-ink-secondary mt-0.5">Your enquiry will be sent directly to the store</p>
          </div>
          <button onClick={onClose} className="p-1.5 text-ink-secondary hover:text-ink-text rounded-lg" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>
        <form onSubmit={submit} className="p-5 space-y-4">
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-elevated/50 border border-border">
            <div className="w-14 h-14 rounded-xl bg-surface border border-border overflow-hidden shrink-0 flex items-center justify-center">
              {product?.imageUrl ? <img src={toProductThumbUrl(product.imageUrl)} alt="" className="w-full h-full object-cover" onError={(e) => (e.currentTarget.style.display = "none")} /> : <Package className="w-6 h-6 text-ink-muted" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-ink-text truncate">{product?.name}</p>
              <p className="text-sm font-extrabold text-accent-text">{formatPrice(product?.price, product?.currency)}</p>
            </div>
            <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ab-status-ok">
              <span className="w-1.5 h-1.5 rounded-full bg-status-ok" /> In Stock
            </span>
          </div>

          {error && <div className="px-3.5 py-2.5 rounded-xl ab-status-danger text-xs font-semibold">{error}</div>}

          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1.5">Your Name</label>
            <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Amit Verma"
              className="w-full px-3.5 py-2.5 bg-canvas border border-border rounded-xl text-sm text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1.5">WhatsApp Number</label>
            <div className="flex items-center gap-2 rounded-xl bg-canvas border border-border focus-within:border-accent px-3 py-1">
              <MessageCircle className="w-4 h-4 text-accent-text shrink-0" />
              <span className="text-sm font-semibold text-ink-secondary border-r border-border pr-2">+91</span>
              <input type="tel" inputMode="numeric" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="98765 43210"
                className="flex-1 min-w-0 py-2 bg-transparent text-sm text-ink-text placeholder-ink-muted focus:outline-none" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1.5">Requirement / Message</label>
            <textarea rows={3} value={form.message} onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
              className="w-full px-3.5 py-2.5 bg-canvas border border-border rounded-xl text-sm text-ink-text focus:outline-none focus:border-accent resize-none" />
          </div>
          <button type="submit" disabled={submitting}
            className="w-full py-3.5 rounded-xl ab-btn-primary text-sm font-black flex items-center justify-center gap-2 disabled:opacity-50">
            <Send className="w-4 h-4 fill-current" /> {submitting ? "Saving…" : "Send Enquiry"} <ArrowRight className="w-4 h-4" />
          </button>
          <p className="text-center text-[11px] text-ink-muted">Direct enquiry to the store — no redirect, no spam.</p>
        </form>
      </div>
    </div>
  );
};

// ---------- Single Product View ----------

const SingleProductView = ({ product, products, org, orgSlug, onEnquire }) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const others = products.filter((p) => p._id !== product._id);
  const inStock = product.stockStatus !== "out_of_stock";
  const heroImageUrl = toProductThumbUrl(product.imageUrl);
  return (
    <div className="min-h-screen bg-canvas text-ink-text font-sans">
      <header className="sticky top-0 z-40 bg-side/95 backdrop-blur-xl border-b border-border">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size="sm" to={null} showText={false} glow={false} />
            <span className="w-px h-6 bg-border" />
            {org?.logoUrl && <img src={org.logoUrl} alt="" className="w-7 h-7 rounded-lg object-cover shrink-0" onError={(e) => (e.currentTarget.style.display = "none")} />}
            <span className="text-sm font-bold text-ink-text truncate">{org?.name}</span>
          </div>
          <Link to={`/store/${orgSlug}`} className="shrink-0 px-3 py-1.5 rounded-lg ab-btn-secondary text-xs font-medium flex items-center gap-1">
            All products ({products.length}) <ArrowRight className="w-3 h-3" strokeWidth={1.5} />
          </Link>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-6">
        <div className="ab-card p-4 sm:p-5 overflow-hidden">
          <div className="rounded-lg bg-elevated/50 border border-border aspect-[4/3] flex items-center justify-center overflow-hidden">
            {heroImageUrl && !heroImgFailed ? <img src={heroImageUrl} alt={product.name} onError={() => setHeroImgFailed(true)} className="w-full h-full object-contain p-3" /> : <Package className="w-12 h-12 text-ink-muted" strokeWidth={1.5} />}
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold text-ink-text mt-4">{product.name}</h1>
          <div className="flex flex-wrap items-center justify-between gap-3 mt-2">
            <span className="text-2xl font-semibold font-mono tabular text-accent-text">{formatPrice(product.price, product.currency)}</span>
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium ${inStock ? "ab-status-ok" : "ab-status-danger"}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${inStock ? "bg-status-ok" : "bg-status-danger"}`} /> {inStock ? "In stock" : "Out of stock"}
            </span>
          </div>
          {product.description && <p className="text-xs text-ink-secondary mt-2 leading-relaxed">{product.description}</p>}
          <p className="text-xs text-ink-muted mt-2">{product.category}</p>
          <button onClick={() => onEnquire(product)} disabled={!inStock}
            className="w-full mt-4 py-3 rounded-lg ab-btn-primary text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-40">
            <MessageCircle className="w-4 h-4" strokeWidth={1.5} /> Enquire on WhatsApp <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {others.length > 0 && (
          <section>
            <h2 className="text-base font-bold text-ink-text mb-3">More Products from {org?.name}</h2>
            <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide -mx-4 px-4">
              {others.map((p) => (
                <button key={p._id} onClick={() => { window.history.replaceState({}, "", `?productId=${p._id}`); window.location.reload(); }} className="shrink-0 w-40 ab-card ab-card-hover p-3 text-left">
                  <div className="h-24 rounded-xl bg-elevated overflow-hidden flex items-center justify-center">
                    {p.imageUrl ? <img src={toProductThumbUrl(p.imageUrl)} alt="" className="w-full h-full object-cover" onError={(e) => (e.currentTarget.style.display = "none")} /> : <Package className="w-7 h-7 text-ink-muted" />}
                  </div>
                  <p className="text-xs font-bold text-ink-text truncate mt-2">{p.name}</p>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-sm font-extrabold text-ink-text">₹{Number(p.price || 0).toLocaleString("en-IN")}</span>
                    <span className={`w-2 h-2 rounded-full ${p.stockStatus === "out_of_stock" ? "bg-status-danger" : "bg-status-ok"}`} />
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        <Link to={`/store/${orgSlug}`} className="block w-full py-3.5 rounded-xl ab-btn-secondary text-sm font-bold text-center hover:border-accentBorder transition-colors">
          Browse Complete Store Catalog ({products.length} Items) <ArrowRight className="w-4 h-4 inline" />
        </Link>
      </main>
    </div>
  );
};

// ---------- Highlighted Product Spotlight (?highlight=<id>) ----------

const HighlightedProductSpotlight = ({ product, onEnquire, onWhatsapp, onDismiss }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const stock = stockLabel(product.stockStatus);
  const heroUrl = toProductThumbUrl(product.imageUrl, "c_limit,w_900,q_auto,f_auto");
  const outOfStock = product.stockStatus === "out_of_stock";

  return (
    <section
      aria-label="Featured Product Spotlight"
      className="mb-8 ab-card border-accentBorder overflow-hidden"
    >
      <div className="grid grid-cols-1 md:grid-cols-12 gap-0">
        <div className="md:col-span-5 bg-elevated/50 aspect-[4/3] md:aspect-auto md:min-h-[280px] flex items-center justify-center relative overflow-hidden border-b md:border-b-0 md:border-r border-border">
          {heroUrl && !imgFailed ? (
            <img
              src={heroUrl}
              alt={product.name}
              onError={() => setImgFailed(true)}
              className="w-full h-full object-contain p-4"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-ink-muted p-6">
              <Package className="w-12 h-12" strokeWidth={1.5} />
              <span className="text-xs font-medium">Product image</span>
            </div>
          )}
          <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-accent-solid text-onAccent">
            Featured product
          </span>
        </div>

        <div className="md:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-md text-xs font-medium text-ink-secondary bg-elevated border border-border">
                  {product.category || "General"}
                </span>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${stock.cls}`}>
                  {stock.text}
                </span>
              </div>
              <button
                type="button"
                onClick={onDismiss}
                className="p-1.5 rounded-lg text-ink-secondary hover:text-ink-text hover:bg-elevated transition-colors"
                aria-label="Close highlight"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <h2 className="text-xl sm:text-2xl font-semibold text-ink-text leading-tight">
              {product.name}
            </h2>

            <div className="text-2xl sm:text-3xl font-semibold font-mono tabular text-accent-text">
              {formatPrice(product.price, product.currency)}
            </div>

            {product.description && (
              <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
                {product.description}
              </p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => onEnquire(product)}
              disabled={outOfStock}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg ab-btn-secondary text-sm font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span>Enquire / Order now</span>
              <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
            </button>
            <a
              href={onWhatsapp(product)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onWhatsapp(product, true)}
              className="sm:w-44 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg ab-btn-primary text-sm font-semibold"
            >
              <MessageCircle className="w-4 h-4" strokeWidth={1.5} />
              <span>WhatsApp</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};

// ---------- Main Storefront Page ----------

export const StorefrontPage = () => {
  const { orgSlug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const productIdParam = searchParams.get("productId");
  const highlightParam = searchParams.get("highlight");
  const [quickInquiryProduct, setQuickInquiryProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [store, setStore] = useState(null);
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [enquiryProduct, setEnquiryProduct] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const fetchStore = async () => {
      try {
        setLoading(true);
        setError("");
        const { default: api } = await import("../../lib/axios.js");
        const res = await api.get(`/store/${orgSlug}`);
        const data = res?.data?.data || res?.data;
        if (!cancelled) {
          setStore(data);
          applySeo(data?.workspace, data?.products?.[0]?.imageUrl);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err?.response?.data?.message || err?.message || "Store not found"
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    if (orgSlug) fetchStore();
    return () => {
      cancelled = true;
    };
  }, [orgSlug]);

  const org = store?.workspace;
  const products = store?.products || [];
  const categories = useMemo(
    () => ["All", ...(store?.categories || [])],
    [store]
  );

  const selectedProduct = useMemo(
    () => (productIdParam ? products.find((p) => String(p._id) === String(productIdParam)) : null),
    [products, productIdParam]
  );
  const highlightedProduct = useMemo(
    () => (highlightParam ? products.find((p) => String(p._id) === String(highlightParam)) : null),
    [products, highlightParam]
  );

  useEffect(() => {
    if (!org) return;
    const spotlight = selectedProduct || highlightedProduct;
    if (spotlight?.imageUrl) {
      applySeo(org, spotlight.imageUrl);
    }
  }, [org, selectedProduct, highlightedProduct]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchesCategory = activeCategory === "All" || p.category === activeCategory;
      const matchesSearch =
        !q ||
        p.name?.toLowerCase().includes(q) ||
        p.description?.toLowerCase().includes(q) ||
        p.category?.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [products, search, activeCategory]);

  const handleWhatsapp = (product, isClick) => {
    const price = formatPrice(product.price, product.currency);
    const text = `Hello ${org?.name || ""}, I saw ${product.name} (Price: ${price}) on your online catalog and want more details.`;
    // Fire-and-forget lightweight lead log for owner tracking
    if (isClick) {
      import("../../lib/axios.js")
        .then(({ default: api }) =>
          api
            .post(`/store/${orgSlug}/whatsapp-lead`, { productId: product._id })
            .catch(() => {})
        )
        .catch(() => {});
    }
    return buildWaLink(org?.whatsappNumber, text);
  };

  const headerWhatsapp = () => {
    const text = `Hello ${org?.name || ""}, I saw your product catalog online and want more details.`;
    window.open(buildWaLink(org?.whatsappNumber, text), "_blank", "noopener");
  };

  // ---------- States ----------
  if (loading) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-full border-2 border-border2 border-t-accent animate-spin" />
          <span className="text-xs text-ink-muted font-semibold">Loading catalog...</span>
        </div>
      </div>
    );
  }

  if (error || !org) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="max-w-sm w-full text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl ab-status-danger flex items-center justify-center mx-auto">
            <Store className="w-7 h-7" />
          </div>
          <h1 className="text-lg font-bold text-ink-text">Store not found</h1>
          <p className="text-xs text-ink-secondary">{error}</p>
        </div>
      </div>
    );
  }

  const dismissHighlight = () => {
    const next = new URLSearchParams(searchParams);
    next.delete("highlight");
    setSearchParams(next, { replace: true });
  };

  if (selectedProduct) {
    return (
      <>
        <SingleProductView product={selectedProduct} products={products} org={org} orgSlug={orgSlug} onEnquire={setQuickInquiryProduct} />
        {quickInquiryProduct && (
          <QuickInquirySheet product={quickInquiryProduct} org={org} orgSlug={orgSlug} onClose={() => setQuickInquiryProduct(null)} />
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-canvas text-ink-text font-sans">
      {/* Store Header (sticky, mobile-first) */}
      <header className="sticky top-0 z-40 bg-side/95 backdrop-blur-md border-b border-border">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-surface border border-border overflow-hidden flex items-center justify-center shrink-0">
            {org.logoUrl ? (
              <img
                src={org.logoUrl}
                alt={org.name}
                className="w-full h-full object-cover"
                onError={(e) => (e.target.style.display = "none")}
              />
            ) : (
              <Store className="w-5 h-5 text-accent-text" strokeWidth={1.5} />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-sm sm:text-base font-semibold text-ink-text truncate">
              {org.name}
            </h1>
            <div className="flex items-center gap-2 text-xs text-ink-secondary">
              {org.location && (
                <span className="flex items-center gap-1 truncate">
                  <MapPin className="w-3 h-3 shrink-0" strokeWidth={1.5} />
                  {org.location}
                </span>
              )}
              {org.tagline && (
                <span className="hidden sm:inline truncate">· {org.tagline}</span>
              )}
            </div>
          </div>
          {org.whatsappNumber && (
            <button
              onClick={headerWhatsapp}
              className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg ab-btn-primary text-xs font-semibold"
            >
              <MessageCircle className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span className="hidden sm:inline">WhatsApp chat</span>
              <span className="sm:hidden">Chat</span>
            </button>
          )}
        </div>

        {/* Search + Category Pills */}
        <div className="max-w-5xl mx-auto px-4 pb-3 space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" strokeWidth={1.5} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products..."
              className="w-full pl-10 pr-4 py-2 bg-surface border border-border rounded-lg text-sm text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent"
            />
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-hide">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap border transition-colors ${
                  activeCategory === cat
                    ? "bg-accentSoft text-accent-text border-accentBorder font-semibold"
                    : "bg-surface text-ink-secondary border-border hover:text-ink-text"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Product Grid */}
      <main className="max-w-5xl mx-auto px-4 py-6 pb-28">
        {highlightedProduct && (
          <HighlightedProductSpotlight
            product={highlightedProduct}
            onEnquire={setEnquiryProduct}
            onWhatsapp={handleWhatsapp}
            onDismiss={dismissHighlight}
          />
        )}
        {highlightedProduct && (
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm sm:text-base font-semibold text-ink-text">
              Full catalog <span className="font-mono tabular text-ink-muted">({products.length})</span>
            </h2>
          </div>
        )}
        {filtered.length === 0 ? (
          <div className="py-20 text-center space-y-3">
            <Package className="w-10 h-10 text-ink-muted mx-auto" strokeWidth={1.5} />
            <p className="text-sm text-ink-secondary">
              {products.length === 0
                ? "Catalog items are being added. Check back soon."
                : "No products match your search."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {filtered.map((p) => (
              <ProductCard
                key={p._id}
                product={p}
                highlighted={Boolean(highlightedProduct && String(p._id) === String(highlightedProduct._id))}
                onEnquire={setEnquiryProduct}
                onWhatsapp={handleWhatsapp}
              />
            ))}
          </div>
        )}

        {/* Powered by */}
        <div className="mt-12 flex items-center justify-center gap-2 text-xs text-ink-muted">
          <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />
          <span>Powered by AutoBiz</span>
        </div>
      </main>

      {/* Floating WhatsApp badge (mobile) */}
      {org.whatsappNumber && (
        <button
          onClick={headerWhatsapp}
          className="sm:hidden fixed bottom-5 right-4 z-40 w-13 h-13 p-3.5 rounded-full ab-btn-primary shadow-lg flex items-center justify-center"
          aria-label="Chat on WhatsApp"
        >
          <MessageCircle className="w-6 h-6" strokeWidth={1.5} />
        </button>
      )}

      {/* Enquiry Bottom Sheet */}
      {enquiryProduct && (
        <EnquireSheet
          product={enquiryProduct}
          org={org}
          onClose={() => setEnquiryProduct(null)}
        />
      )}
    </div>
  );
};

export default StorefrontPage;
