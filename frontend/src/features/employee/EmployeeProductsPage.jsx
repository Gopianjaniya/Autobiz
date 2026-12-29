import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Package, Link2, Check, MessageCircle, Loader2 } from "lucide-react";
import { productsApi } from "../products/products.api.js";
import { useAuthStore } from "../../store/authStore.js";
import { useUIStore } from "../../store/uiStore.js";
import { toProductThumbUrl } from "../../utils/cloudinaryUrl.js";

export const EmployeeProductsPage = () => {
  const { user, currentWorkspace, workspace, workspaces } = useAuthStore();
  const { globalSearch } = useUIStore();
  const activeWs = currentWorkspace || workspace;
  const wsId = activeWs?._id || activeWs?.id;
  const [copiedId, setCopiedId] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ["emp-products"],
    queryFn: () => productsApi.list(),
    refetchInterval: 30000,
  });
  const { data: orgRes } = useQuery({
    queryKey: ["emp-org", wsId],
    queryFn: () => productsApi.getWorkspace(wsId),
    enabled: Boolean(wsId),
  });

  const products = data?.data?.products || data?.products || [];
  const q = globalSearch.trim().toLowerCase();
  const filteredProducts = products.filter(
    (p) => !q || [p.name, p.category, p.description].some((v) => String(v || "").toLowerCase().includes(q))
  );

  const orgSlug =
    orgRes?.data?.workspace?.slug ||
    orgRes?.workspace?.slug ||
    activeWs?.slug ||
    user?.organization?.slug ||
    workspaces?.[0]?.slug ||
    "";
  const orgName = activeWs?.name || user?.organization?.name || "AutoBiz Store";

  const productStoreUrl = (productId) =>
    orgSlug ? `${window.location.origin}/store/${orgSlug}?productId=${productId}` : window.location.origin;

  const copyDirectLink = async (productId) => {
    if (!orgSlug) return;
    const url = productStoreUrl(productId);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = url;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopiedId(productId);
    setTimeout(() => setCopiedId((c) => (c === productId ? null : c)), 2500);
  };

  const shareOnWhatsApp = (product) => {
    const priceStr = `₹${Number(product.price || 0).toLocaleString("en-IN")}`;
    const url = productStoreUrl(product._id);
    const text = `Check out *${product.name}* (${priceStr}) at *${orgName}*:\n${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  };

  return (
    <div className="page-fade space-y-4 sm:space-y-5 max-w-6xl mx-auto">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold text-ink-text tracking-tight">Product catalog</h1>
        <p className="text-xs sm:text-sm text-ink-secondary mt-1">
          Copy direct enquiry links or share products directly on WhatsApp.
        </p>
      </div>

      {isLoading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-accent-text" />
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="ab-card p-8 text-center text-xs text-ink-muted">
          No products found in the catalog.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredProducts.map((p) => (
            <div
              key={p._id}
              className="ab-card ab-card-hover p-4 space-y-3 flex flex-col justify-between"
            >
              <div className="space-y-2">
                <div className="h-36 rounded-lg bg-elevated border border-border flex items-center justify-center overflow-hidden">
                  {p.imageUrl ? (
                    <img
                      src={toProductThumbUrl(p.imageUrl)}
                      alt={p.name}
                      loading="lazy"
                      className="h-full w-full object-contain p-2"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                    />
                  ) : (
                    <Package className="w-8 h-8 text-ink-muted" strokeWidth={1.5} />
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-ink-secondary truncate">{p.category || "General"}</p>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] font-medium ${
                      p.stockStatus === "out_of_stock"
                        ? "ab-status-danger"
                        : p.stockStatus === "preorder"
                        ? "ab-status-warn"
                        : "ab-status-ok"
                    }`}
                  >
                    {p.stockStatus === "out_of_stock"
                      ? "Out of stock"
                      : p.stockStatus === "preorder"
                      ? "Pre-order"
                      : "In stock"}
                  </span>
                </div>
                <h3 className="text-sm sm:text-base font-semibold text-ink-text truncate">{p.name}</h3>
                {p.description && <p className="text-xs text-ink-secondary line-clamp-2">{p.description}</p>}
                <p className="text-lg font-semibold font-mono tabular text-accent-text">
                  ₹{Number(p.price || 0).toLocaleString("en-IN")}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={!orgSlug}
                  onClick={() => copyDirectLink(p._id)}
                  className={`min-h-[36px] py-2 px-2.5 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40 ${
                    copiedId === p._id
                      ? "ab-status-ok"
                      : "ab-btn-secondary"
                  }`}
                >
                  {copiedId === p._id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-status-ok" strokeWidth={1.5} /> Copied
                    </>
                  ) : (
                    <>
                      <Link2 className="w-3.5 h-3.5 text-ink-secondary" strokeWidth={1.5} /> Copy link
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={!orgSlug}
                  onClick={() => shareOnWhatsApp(p)}
                  className="min-h-[36px] py-2 px-2.5 rounded-lg ab-btn-primary text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40"
                >
                  <MessageCircle className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Share</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default EmployeeProductsPage;
