/**
 * PRD §66 — controlled status transitions. Keyed by status `code` (the stable
 * identifier of a seeded status), never by its editable display name.
 *
 * A status an administrator added (any code not listed here) is not
 * restricted in either direction: Phase 1 has no screen for configuring
 * transitions (§66 leaves a configurable workflow engine to Phase 3), so
 * restricting unknown codes would make custom statuses unusable.
 *
 * Beyond the PRD's list: New may also be rejected/marked duplicate/cancelled
 * without being opened first, Closed and Rejected/Duplicate/Cancelled may be
 * reopened (§68), and Reopened may be resolved only via Assigned/In Progress.
 */
export const STATUS_TRANSITIONS: Record<string, readonly string[]> = {
  NEW: ["OPEN", "REJECTED", "DUPLICATE", "CANCELLED"],
  OPEN: ["ASSIGNED", "REJECTED", "DUPLICATE", "CANCELLED"],
  ASSIGNED: ["IN_PROGRESS"],
  IN_PROGRESS: ["RESOLVED", "PENDING_CUSTOMER", "PENDING_VENDOR"],
  PENDING_CUSTOMER: ["IN_PROGRESS"],
  PENDING_VENDOR: ["IN_PROGRESS"],
  RESOLVED: ["CLOSED", "REOPENED"],
  CLOSED: ["REOPENED"],
  REOPENED: ["ASSIGNED", "IN_PROGRESS"],
  REJECTED: ["REOPENED"],
  DUPLICATE: ["REOPENED"],
  CANCELLED: ["REOPENED"],
};

export function isTransitionAllowed(fromCode: string, toCode: string): boolean {
  if (fromCode === toCode) return false;
  const allowed = STATUS_TRANSITIONS[fromCode];
  if (!allowed || !(toCode in STATUS_TRANSITIONS)) return true;
  return allowed.includes(toCode);
}
