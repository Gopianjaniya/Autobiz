export const normalizeStatus = (s) =>
  String(s || "").trim().toLowerCase().replace(/[\s-]+/g, "_");

export const PENDING_STATUSES = ["new", "pending", "todo", "reopened", ""];
export const IN_PROGRESS_STATUSES = ["in_progress", "inprogress", "review"];
export const COMPLETED_STATUSES = ["resolved", "completed", "delivered", "done", "closed"];

export const isPendingStatus = (s) => PENDING_STATUSES.includes(normalizeStatus(s));
export const isInProgressStatus = (s) => IN_PROGRESS_STATUSES.includes(normalizeStatus(s));
export const isCompletedStatus = (s) => COMPLETED_STATUSES.includes(normalizeStatus(s));

export const matchesStatusBucket = (s, bucket) => {
  if (bucket === "pending" || bucket === "new") return isPendingStatus(s);
  if (bucket === "in_progress") return isInProgressStatus(s);
  if (bucket === "completed" || bucket === "resolved") return isCompletedStatus(s);
  return true;
};
