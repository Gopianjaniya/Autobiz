import React, { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Phone,
  Send,
  ArrowLeft,
  User,
  Check,
  CheckCheck,
  X,
  Loader2,
  MessageCircle,
  UserCheck,
} from "lucide-react";
import { chatApi } from "./chat.api.js";
import { useAuthStore } from "../../store/authStore.js";
import { prettyIndianPhone } from "../../utils/phoneUtils.js";

const DEPT_BADGE_CLS = {
  Sales: "bg-accentSoft text-accent-text border-accentBorder",
  Delivery: "ab-status-warn",
  Support: "ab-status-info",
  Operations: "bg-elevated text-ink-secondary border-border2",
};

export const getDepartmentBadgeClass = (dept) =>
  DEPT_BADGE_CLS[dept] || DEPT_BADGE_CLS.Operations;

export const WhatsAppChatPanel = ({ enquiry: initialEnquiry, onClose, onBack, compact = false }) => {
  const { user, currentWorkspace, workspace } = useAuthStore();
  const activeWs = currentWorkspace || workspace;
  const queryClient = useQueryClient();
  const enquiryId = initialEnquiry?._id;
  const [draft, setDraft] = useState("");
  const [sendError, setSendError] = useState("");
  const [simNotice, setSimNotice] = useState(false);
  const bottomRef = useRef(null);
  const prefilledForIdRef = useRef(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["wa-messages", enquiryId],
    queryFn: () => chatApi.getEnquiryMessages(enquiryId),
    enabled: Boolean(enquiryId),
    refetchInterval: 5000,
  });

  const payload = data?.data || data || {};
  const enquiry = payload.enquiry || initialEnquiry;
  const messages = payload.messages || [];

  const { data: statusRes } = useQuery({
    queryKey: ["wa-status"],
    queryFn: () => chatApi.getStatus(),
    staleTime: 60000,
  });
  const waStatus = statusRes?.data || statusRes || {};
  const cloudConfigured = waStatus?.configured;

  const staffName = user?.name || (user?.email ? user.email.split("@")[0] : "Team");
  const workspaceName = activeWs?.name || "our team";
  const department = enquiry?.department || enquiry?.category || "Sales";
  const productName = enquiry?.metadata?.productName || enquiry?.subject || "your enquiry";

  const starterGreeting = `Hi ${enquiry?.name || "there"}, this is ${staffName} from ${workspaceName} (${department}) regarding your enquiry for ${productName}. How can I assist you today?`;

  useEffect(() => {
    if (!enquiryId) return;
    setSendError("");
    setSimNotice(false);
    if (prefilledForIdRef.current !== enquiryId && !isLoading && messages.length === 0) {
      setDraft(starterGreeting);
      prefilledForIdRef.current = enquiryId;
    } else if (prefilledForIdRef.current !== enquiryId && !isLoading && messages.length > 0) {
      setDraft("");
      prefilledForIdRef.current = enquiryId;
    }
  }, [enquiryId, isLoading, messages.length, starterGreeting]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const sendMutation = useMutation({
    mutationFn: (text) => chatApi.sendEnquiryMessage(enquiryId, text),
    onSuccess: (res, sentText) => {
      const d = res?.data || res || {};
      if (d.simulated) setSimNotice(true);
      setDraft("");
      setSendError("");
      queryClient.invalidateQueries({ queryKey: ["wa-messages", enquiryId] });
      queryClient.invalidateQueries({ queryKey: ["wa-threads"] });
      queryClient.invalidateQueries({ queryKey: ["md-enq"] });
      queryClient.invalidateQueries({ queryKey: ["emp-enq"] });
      queryClient.invalidateQueries({ queryKey: ["sidebar-badges"] });
    },
    onError: (err) => {
      setSendError(err?.response?.data?.message || err?.message || "Failed to send WhatsApp message");
    },
  });

  const handleSend = (e) => {
    e?.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sendMutation.isPending) return;
    // Stay in-app: never redirect to WhatsApp. The message is sent via the
    // backend (Cloud API) or saved to the thread when the API is not connected.
    sendMutation.mutate(trimmed);
  };

  if (!enquiry) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center text-ink-secondary bg-canvas">
        <MessageCircle className="w-9 h-9 text-accent/50 mb-3" strokeWidth={1.5} />
        <p className="text-sm font-medium text-ink-text">Select an enquiry to open chat</p>
        <p className="text-xs text-ink-muted mt-1">All replies send from the official shop WhatsApp number.</p>
      </div>
    );
  }

  const assignedName = enquiry.assignedTo?.name || "Unassigned";
  const formattedPhone = enquiry.phone ? prettyIndianPhone(enquiry.phone) : "";

  const normalizedInitialText = String(enquiry.message || "").trim();
  const hasInitialInMessages =
    Boolean(normalizedInitialText) &&
    messages.some(
      (m) =>
        m.senderType === "customer" &&
        String(m.text || "").trim() === normalizedInitialText
    );
  const showOpeningEnquiryBubble = Boolean(normalizedInitialText) && !hasInitialInMessages;

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden bg-canvas text-ink-text">
      {/* Header */}
      <div className="px-3 sm:px-4 py-3 border-b border-border bg-surface flex items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="lg:hidden p-1.5 -ml-1 rounded-lg text-ink-secondary hover:text-ink-text hover:bg-elevated shrink-0 transition-colors"
              aria-label="Back to chats"
            >
              <ArrowLeft className="w-5 h-5" strokeWidth={1.75} />
            </button>
          )}
          <div className="w-9 h-9 rounded-full bg-elevated border border-border2 flex items-center justify-center shrink-0 text-ink-secondary">
            <User className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm sm:text-base font-semibold text-ink-text truncate">
                {enquiry.name}
              </h3>
              <span className={`px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-medium border ${getDepartmentBadgeClass(department)}`}>
                {department}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary mt-0.5">
              {formattedPhone && (
                <span className="font-mono tabular text-ink-secondary truncate">{formattedPhone}</span>
              )}
              <span className="hidden sm:inline-flex items-center gap-1 text-ink-muted">
                <UserCheck className="w-3.5 h-3.5 text-accent-text" strokeWidth={1.5} /> {assignedName}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {enquiry.phone && (
            <a
              href={`tel:${enquiry.phone}`}
              className="px-3 py-1.5 rounded-full sm:rounded-lg bg-accentSoft hover:bg-accentBorder border border-accentBorder text-xs font-medium text-accent-text inline-flex items-center gap-1.5 transition-colors"
            >
              <Phone className="w-3.5 h-3.5 text-accent-text" strokeWidth={1.75} />
              <span>Call</span>
            </a>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-ink-secondary hover:text-ink-text hover:bg-elevated"
              aria-label="Close chat"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>

      {/* Enquiry Context Strip */}
      <div className="px-3 sm:px-4 py-2 bg-surface/80 border-b border-border text-xs flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span className="font-medium text-ink-secondary truncate">
          Enquiry: <span className="text-ink-text">{productName}</span>
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDraft(starterGreeting)}
            className="px-2.5 py-1 rounded-md bg-accentSoft hover:bg-accentBorder border border-accentBorder text-[11px] font-medium text-accent-text transition-colors"
          >
            Starter greeting
          </button>
          {enquiry.aiDraftReply && (
            <button
              type="button"
              onClick={() => setDraft(enquiry.aiDraftReply)}
              className="px-2.5 py-1 rounded-md bg-elevated hover:bg-border border border-border text-[11px] font-medium text-ink-secondary hover:text-ink-text transition-colors"
            >
              Use suggested reply
            </button>
          )}
        </div>
      </div>

      {/* Messages Thread */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 py-3.5 space-y-3">
        {isLoading ? (
          <div className="py-12 flex items-center justify-center text-ink-secondary gap-2 text-xs">
            <Loader2 className="w-4 h-4 animate-spin text-accent-text" /> Loading WhatsApp thread…
          </div>
        ) : error ? (
          <div className="p-4 rounded-lg ab-status-danger text-xs font-medium">
            {error?.response?.data?.message || "Cannot load chat messages for this enquiry"}
          </div>
        ) : !showOpeningEnquiryBubble && messages.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-xs font-medium text-ink-text">No WhatsApp messages yet</p>
            <p className="text-xs text-ink-muted max-w-xs mx-auto">
              Send the starter greeting below from your official shop WhatsApp number. Status transitions to In progress automatically.
            </p>
          </div>
        ) : (
          <>
            {showOpeningEnquiryBubble && (
              <div className="flex flex-col items-start">
                <div className="max-w-[85%] rounded-2xl rounded-tl-sm px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed bg-surface border border-border text-ink-text shadow-2xs">
                  <p className="whitespace-pre-wrap break-words">{normalizedInitialText}</p>
                  {enquiry.createdAt && (
                    <div className="mt-1 flex items-center gap-1.5 text-[10px] font-mono tabular text-ink-muted">
                      <span>
                        {new Date(enquiry.createdAt).toLocaleTimeString("en-IN", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {messages.map((m) => {
              const isStaff = m.senderType === "staff";
              return (
                <div
                  key={m._id}
                  className={`flex flex-col ${isStaff ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed ${
                      isStaff
                        ? "ab-brand-grad text-white rounded-br-sm shadow-sm"
                        : "bg-surface border border-border text-ink-text rounded-tl-sm shadow-2xs"
                    }`}
                  >
                    <p className="whitespace-pre-wrap break-words">{m.text}</p>
                    <div className={`mt-1 flex items-center gap-1.5 text-[10px] font-mono tabular ${isStaff ? "justify-end text-white/80" : "text-ink-muted"}`}>
                      <span>
                        {new Date(m.createdAt).toLocaleTimeString("en-IN", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      {isStaff && (
                        m.status === "read" ? (
                          <CheckCheck className="w-3 h-3 text-white" strokeWidth={1.75} />
                        ) : m.status === "delivered" ? (
                          <CheckCheck className="w-3 h-3" strokeWidth={1.5} />
                        ) : (
                          <Check className="w-3 h-3" strokeWidth={1.5} />
                        )
                      )}
                    </div>
                  </div>
                  {isStaff && m.senderStaffName && (
                    <span className="text-[11px] text-ink-muted mt-1 px-1">
                      Sent by {m.senderStaffName}
                    </span>
                  )}
                </div>
              );
            })}

            {showOpeningEnquiryBubble && messages.length === 0 && (
              <p className="text-[11px] text-center text-ink-muted pt-2">
                Send your reply below via the official shop WhatsApp number.
              </p>
            )}
          </>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <form onSubmit={handleSend} className="px-3 py-2.5 border-t border-border bg-surface space-y-2 shrink-0">
        {sendError && (
          <div className="px-3 py-1.5 rounded-lg ab-status-danger text-xs font-medium">
            {sendError}
          </div>
        )}
        {(simNotice || cloudConfigured === false) && (
          <div className="px-3 py-1.5 rounded-lg ab-status-warn text-[11px] flex flex-wrap items-center justify-between gap-2">
            <span>
              {cloudConfigured === false
                ? "Cloud API not connected — message is saved to the thread, live delivery is off."
                : "Saved locally. Live delivery is off — message stays in this thread."}
            </span>
          </div>
        )}
        <div className="flex items-end gap-2">
          <textarea
            rows={draft.length > 55 ? 2 : 1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder={
              formattedPhone
                ? `Message ${formattedPhone}…`
                : "Message customer from official shop number…"
            }
            className="flex-1 px-4 py-2.5 bg-canvas border border-border rounded-2xl sm:rounded-lg text-xs sm:text-sm text-ink-text placeholder-ink-muted focus:outline-none focus:border-accent resize-none leading-snug"
          />
          <button
            type="submit"
            disabled={!draft.trim() || sendMutation.isPending}
            aria-label="Send WhatsApp message"
            className="h-10 w-10 sm:w-auto sm:px-4 rounded-full sm:rounded-lg ab-btn-primary font-semibold text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-45 shrink-0"
          >
            {sendMutation.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" strokeWidth={1.75} />
            )}
            <span className="hidden sm:inline">Send</span>
          </button>
        </div>
      </form>
    </div>
  );
};
