import { useEffect, useRef } from "react";
import { io } from "socket.io-client";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "../../store/authStore.js";

export function playWhatsAppChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.11);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
  } catch {
    /* ignore audio autoplay blocks */
  }
}

export function useWhatsAppSocket({ onIncoming } = {}) {
  const { token, user } = useAuthStore();
  const queryClient = useQueryClient();
  const onIncomingRef = useRef(onIncoming);
  onIncomingRef.current = onIncoming;

  useEffect(() => {
    if (!token || !user?._id) return undefined;

    const apiBase = import.meta.env.VITE_API_BASE_URL || "";
    const socketOrigin = /^https?:\/\//i.test(apiBase)
      ? new URL(apiBase).origin
      : window.location.origin;

    const socket = io(socketOrigin, {
      auth: { token },
      transports: ["websocket", "polling"],
      reconnectionAttempts: 5,
    });

    const refreshQueries = (enquiryId) => {
      queryClient.invalidateQueries({ queryKey: ["wa-threads"] });
      if (enquiryId) {
        queryClient.invalidateQueries({ queryKey: ["wa-messages", String(enquiryId)] });
      }
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["md-enq"] });
      queryClient.invalidateQueries({ queryKey: ["emp-enq"] });
      queryClient.invalidateQueries({ queryKey: ["sidebar-badges"] });
    };

    socket.on("whatsapp:incoming", (payload) => {
      refreshQueries(payload?.enquiryId);
      playWhatsAppChime();
      if (typeof onIncomingRef.current === "function") {
        onIncomingRef.current(payload);
      }
    });

    socket.on("whatsapp:message", (payload) => {
      refreshQueries(payload?.enquiryId);
    });

    return () => {
      socket.disconnect();
    };
  }, [token, user?._id, queryClient]);
}
