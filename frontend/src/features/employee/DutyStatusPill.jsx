import React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useAuthStore } from "../../store/authStore.js";
import { authApi } from "../auth/auth.api.js";

/**
 * Interactive duty availability toggle pill (`On Duty` vs `On Leave / Busy`).
 * Syncs with `/users/duty-status` so AI/department auto-routing skips employees when away.
 */
export const DutyStatusPill = ({ className = "" }) => {
  const { user, updateUserFields } = useAuthStore();
  const queryClient = useQueryClient();
  const dutyStatus = user?.dutyStatus === "away" ? "away" : "on_duty";
  const isOnDuty = dutyStatus === "on_duty";

  const mutation = useMutation({
    mutationFn: (nextStatus) => authApi.updateDutyStatus(nextStatus),
    onMutate: async (nextStatus) => {
      const prevStatus = dutyStatus;
      updateUserFields({ dutyStatus: nextStatus });
      return { prevStatus };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prevStatus) {
        updateUserFields({ dutyStatus: ctx.prevStatus });
      }
    },
    onSuccess: (res) => {
      const saved = res?.data?.dutyStatus || res?.dutyStatus || res?.data?.user?.dutyStatus;
      if (saved) updateUserFields({ dutyStatus: saved });
      queryClient.invalidateQueries({ queryKey: ["auth-me"] });
    },
  });

  const toggle = () => {
    if (mutation.isPending) return;
    mutation.mutate(isOnDuty ? "away" : "on_duty");
  };

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={mutation.isPending}
      title={
        isOnDuty
          ? "You are On Duty — AI auto-routing can assign new leads to you. Tap to mark On Leave / Busy."
          : "You are On Leave / Busy — AI auto-routing skips you. Tap to switch back to On Duty."
      }
      aria-pressed={!isOnDuty}
      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors select-none ${
        isOnDuty
          ? "ab-status-ok"
          : "ab-status-warn"
      } ${className}`}
    >
      {mutation.isPending ? (
        <Loader2 className="w-2.5 h-2.5 animate-spin shrink-0" />
      ) : (
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${
            isOnDuty ? "bg-status-ok" : "bg-status-warn"
          }`}
        />
      )}
      <span className="whitespace-nowrap">{isOnDuty ? "On duty" : "On leave / busy"}</span>
    </button>
  );
};
