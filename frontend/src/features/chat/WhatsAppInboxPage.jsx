import React, { useState, useEffect, useRef } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Search, MessageCircle, Loader2, BellRing } from "lucide-react";
import { chatApi } from "./chat.api.js";
import { WhatsAppChatPanel, getDepartmentBadgeClass } from "./WhatsAppChatPanel.jsx";
import { useWhatsAppSocket } from "./useWhatsAppSocket.js";
import { useAuthStore } from "../../store/authStore.js";
import { prettyIndianPhone } from "../../utils/phoneUtils.js";

const normalizeDigits = (val) => String(val || "").replace(/\D/g, "").slice(-10);

export const WhatsAppInboxPage = () => {
  const { user, currentWorkspace, workspace } = useAuthStore();
  const [searchParams] = useSearchParams();
  const location = useLocation();

  const queryEnquiryId = searchParams.get("enquiryId");
  const queryPhone = searchParams.get("phone");
  const stateEnquiry = location.state?.enquiry || null;

  const activeWs = currentWorkspace || workspace;
  const wsId = activeWs?._id || activeWs?.id;

  const rawGlobalRole = (user?.role || "").toLowerCase();
  const rawWsRole = (activeWs?.role || "").toLowerCase();
  const isOwnerOrAdmin =
    rawGlobalRole !== "employee" &&
    ["owner", "admin", "manager"].includes(rawWsRole || rawGlobalRole);

  const staffDept = activeWs?.category || user?.department || "Assigned";

  const [deptFilter, setDeptFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(() => queryEnquiryId || stateEnquiry?._id || null);
  const [mobileShowChat, setMobileShowChat] = useState(() =>
    Boolean(queryEnquiryId || queryPhone || stateEnquiry?._id)
  );
  const [incomingAlert, setIncomingAlert] = useState("");
  const activeItemRef = useRef(null);

  useEffect(() => {
    const incomingId = queryEnquiryId || stateEnquiry?._id;
    if (incomingId || queryPhone) {
      if (incomingId) setSelectedId(incomingId);
      setMobileShowChat(true);
      setDeptFilter("All");
      setSearch("");
    }
  }, [queryEnquiryId, queryPhone, stateEnquiry?._id]);

  useWhatsAppSocket({
    onIncoming: (payload) => {
      if (payload?.customerName) {
        setIncomingAlert(
          `New WhatsApp message from ${payload.customerName} (${payload.department || "Enquiry"})`
        );
        setTimeout(() => setIncomingAlert(""), 5000);
      }
    },
  });

  const { data, isLoading } = useQuery({
    queryKey: ["wa-threads", wsId, isOwnerOrAdmin ? deptFilter : "staff", search],
    queryFn: () =>
      chatApi.getThreads({
        ...(isOwnerOrAdmin && deptFilter !== "All" ? { department: deptFilter } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
      }),
    enabled: Boolean(wsId),
    refetchInterval: 10000,
  });

  const payload = data?.data || data || {};
  const threads = payload.threads || [];
  const deptCounts = payload.departmentCounts || {};
  const unreadTotal = payload.unreadTotal || 0;

  const targetPhoneDigits = normalizeDigits(queryPhone || stateEnquiry?.phone);

  const matchedThread =
    threads.find((t) => selectedId && String(t.enquiryId) === String(selectedId)) ||
    (targetPhoneDigits
      ? threads.find(
          (t) =>
            normalizeDigits(t.customerPhone || t.enquiry?.phone) === targetPhoneDigits
        )
      : null) ||
    null;

  const selectedThread = matchedThread || (!selectedId && !queryPhone ? threads[0] || null : null);

  const fallbackDeepLinkEnquiry =
    !selectedThread && selectedId
      ? { _id: selectedId, phone: queryPhone || "" }
      : null;

  const activeEnquiry =
    selectedThread?.enquiry ||
    (stateEnquiry && (!selectedId || String(stateEnquiry._id) === String(selectedId))
      ? stateEnquiry
      : fallbackDeepLinkEnquiry || (!queryPhone && !selectedId ? threads[0]?.enquiry || null : null));

  const activeEnquiryId = activeEnquiry?._id || selectedThread?.enquiryId || null;

  useEffect(() => {
    if (activeItemRef.current) {
      activeItemRef.current.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [activeEnquiryId]);

  return (
    <div
      className={`page-fade flex flex-col gap-2 sm:gap-3 flex-1 min-h-0 h-full overflow-hidden ${
        mobileShowChat ? "p-0 md:p-0" : "p-3 md:p-0"
      }`}
    >
      {incomingAlert && (
        <div className="shrink-0 mx-3 md:mx-0 px-4 py-2 rounded-lg bg-accentSoft border border-accentBorder text-accent-text text-xs font-medium flex items-center gap-2">
          <BellRing className="w-4 h-4 shrink-0" strokeWidth={1.5} />
          <span>{incomingAlert}</span>
        </div>
      )}

      {/* Pinned Top Title & Department Filter Tabs (hidden on mobile when full-screen chat is open) */}
      <div
        className={`shrink-0 flex-wrap items-center justify-between gap-3 ${
          mobileShowChat ? "hidden lg:flex" : "flex"
        }`}
      >
        <div>
          <h1 className="text-lg sm:text-xl font-semibold text-ink-text flex items-center gap-2.5">
            <MessageCircle className="w-5 h-5 text-accent-text" strokeWidth={1.5} />
            <span>WhatsApp inbox</span>
            {unreadTotal > 0 && (
              <span className="px-2 py-0.5 rounded-full text-xs font-medium font-mono tabular bg-accent-solid text-onAccent">
                {unreadTotal} unread
              </span>
            )}
          </h1>
          <p className="text-xs text-ink-secondary mt-0.5">
            {isOwnerOrAdmin
              ? "Customer WhatsApp threads across Sales, Delivery & Support from your official shop number."
              : `Department inbox (${staffDept}) — shows only threads assigned to you.`}
          </p>
        </div>

        {isOwnerOrAdmin && (
          <div className="flex flex-wrap items-center gap-1 bg-surface p-1 rounded-lg border border-border text-xs font-medium">
            {["All", "Sales", "Delivery", "Support"].map((dept) => {
              const count = deptCounts[dept] ?? (dept === "All" ? threads.length : 0);
              return (
                <button
                  key={dept}
                  type="button"
                  onClick={() => setDeptFilter(dept)}
                  className={`px-3 py-1.5 rounded-md font-mono tabular transition-colors duration-150 ${
                    deptFilter === dept
                      ? "bg-accentSoft text-accent-text border border-accentBorder font-semibold"
                      : "text-ink-secondary hover:text-ink-text"
                  }`}
                >
                  {dept} {dept === "All" || deptFilter === "All" ? `(${count})` : ""}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Fixed-height Master-Detail Container (No Outer Page Scroll) */}
      <div
        className={`flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 bg-surface overflow-hidden ${
          mobileShowChat
            ? "rounded-none border-0 lg:rounded-2xl lg:border lg:border-border lg:shadow-card"
            : "rounded-2xl border border-border shadow-card"
        }`}
      >
        {/* Left: Independent Scrollable Customer Thread List (Full-width on mobile Step A, hidden during Step B chat) */}
        <div
          className={`${
            mobileShowChat ? "hidden lg:flex" : "flex"
          } lg:col-span-5 lg:border-r border-border flex-col flex-1 min-h-0 h-full overflow-hidden`}
        >
          <div className="shrink-0 p-3 border-b border-border">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" strokeWidth={1.5} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer, phone, or product…"
                className="w-full pl-9 pr-3 py-2 bg-canvas border border-border rounded-lg text-xs text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent"
              />
            </div>
          </div>

          <div className="flex-1 min-h-0 h-full overflow-y-auto divide-y divide-border">
            {isLoading ? (
              <div className="py-12 flex items-center justify-center text-ink-secondary gap-2 text-xs">
                <Loader2 className="w-4 h-4 animate-spin text-accent-text" /> Loading chats…
              </div>
            ) : threads.length === 0 ? (
              <div className="py-14 px-4 text-center text-xs text-ink-muted">
                No WhatsApp conversations match this filter yet.
              </div>
            ) : (
              threads.map((t) => {
                const isActive = String(activeEnquiryId) === String(t.enquiryId);
                return (
                  <button
                    key={t.enquiryId}
                    ref={isActive ? activeItemRef : null}
                    type="button"
                    onClick={() => {
                      setSelectedId(t.enquiryId);
                      setMobileShowChat(true);
                    }}
                    className={`w-full text-left p-3.5 transition-colors duration-150 ${
                      isActive ? "bg-elevated border-l-2 border-accent" : "hover:bg-elevated/60"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink-text truncate">{t.enquiry?.name}</p>
                        {t.enquiry?.phone && (
                          <p className="text-[11px] font-mono tabular text-ink-muted">
                            {prettyIndianPhone(t.enquiry.phone)}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {t.unreadCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold font-mono tabular bg-accent-solid text-onAccent">
                            {t.unreadCount}
                          </span>
                        )}
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${getDepartmentBadgeClass(t.department)}`}>
                          {t.department}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-ink-secondary mt-1.5 line-clamp-1">
                      {t.lastSenderType === "staff" && t.lastSenderStaffName
                        ? `${t.lastSenderStaffName}: ${t.lastText}`
                        : t.lastText}
                    </p>

                    <div className="flex items-center justify-between gap-2 mt-2 text-[11px] text-ink-muted">
                      <span className="truncate">
                        {t.assignedTo?.name || "Unassigned"} · {t.department}
                      </span>
                      <span className="font-mono tabular">
                        {t.lastActivityAt
                          ? new Date(t.lastActivityAt).toLocaleTimeString("en-IN", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : ""}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Active Chat Pane (Full-screen on mobile Step B, side-by-side on desktop) */}
        <div
          className={`${
            mobileShowChat ? "flex" : "hidden lg:flex"
          } lg:col-span-7 flex-col flex-1 min-h-0 h-full overflow-hidden`}
        >
          <WhatsAppChatPanel
            enquiry={activeEnquiry}
            onBack={() => setMobileShowChat(false)}
          />
        </div>
      </div>
    </div>
  );
};
