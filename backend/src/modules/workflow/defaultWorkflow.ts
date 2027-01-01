/**
 * PRD Phase 3 §9.2 — the seeded Global Default Workflow. This is seed data
 * only: at runtime every transition comes from the published workflow rows.
 */
export const DEFAULT_TRANSITIONS: Record<string, readonly string[]> = {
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

/** Transitions the system may perform itself (assignment, customer reply, auto-close). */
const AUTOMATIC = new Set(["NEW>OPEN", "OPEN>ASSIGNED", "REOPENED>ASSIGNED", "PENDING_CUSTOMER>IN_PROGRESS", "RESOLVED>CLOSED"]);
export interface SeedStatus {
  code: string;
  isResolved: boolean;
  isClosed: boolean;
}

/** What the portal allowed before Phase 3: reopen anything resolved or closed, and confirm-close a resolved ticket. */
function customerMay(from: SeedStatus, to: SeedStatus): boolean {
  if (to.code === "REOPENED") return from.isResolved || from.isClosed;
  return to.code === "CLOSED" && from.isResolved && !from.isClosed;
}

export interface SeedTransition {
  from: string;
  to: string;
  isAutomatic: boolean;
  customerAvailable: boolean;
}

/**
 * The listed transitions, plus — for every administrator-added status —
 * transitions both ways with every other status, which is how such a status
 * behaved before Phase 3 (§9.2).
 */
export function buildDefaultTransitions(statuses: SeedStatus[]): SeedTransition[] {
  const statusCodes = statuses.map((s) => s.code);
  const byCode = new Map(statuses.map((s) => [s.code, s]));
  const known = new Set(statusCodes);
  const pairs: [string, string][] = [];
  for (const [from, targets] of Object.entries(DEFAULT_TRANSITIONS)) {
    for (const to of targets) if (known.has(from) && known.has(to)) pairs.push([from, to]);
  }
  const custom = statusCodes.filter((code) => !(code in DEFAULT_TRANSITIONS));
  const seen = new Set(pairs.map(([f, t]) => `${f}>${t}`));
  for (const code of custom) {
    for (const other of statusCodes) {
      for (const [from, to] of [[code, other], [other, code]] as [string, string][]) {
        const key = `${from}>${to}`;
        if (from !== to && !seen.has(key)) {
          seen.add(key);
          pairs.push([from, to]);
        }
      }
    }
  }
  return pairs.map(([from, to]) => ({
    from,
    to,
    isAutomatic: AUTOMATIC.has(`${from}>${to}`),
    customerAvailable: customerMay(byCode.get(from)!, byCode.get(to)!),
  }));
}
