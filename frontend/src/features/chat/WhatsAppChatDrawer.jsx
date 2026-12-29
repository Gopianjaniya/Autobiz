import React from "react";
import { createPortal } from "react-dom";
import { WhatsAppChatPanel } from "./WhatsAppChatPanel.jsx";

export const WhatsAppChatDrawer = ({ enquiry, onClose }) => {
  if (!enquiry) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm flex justify-end"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-lg h-full bg-side border-l border-border shadow-card overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <WhatsAppChatPanel enquiry={enquiry} onClose={onClose} />
      </div>
    </div>,
    document.body
  );
};
