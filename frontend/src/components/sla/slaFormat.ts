/**
 * Sprint 23 (SLA UI) — small, dependency-free duration/percent helpers
 * shared by `SlaBadge`/`SlaCountdown`/`SlaProgressBar`. No `date-fns` or
 * similar is already in this frontend's dependency tree (checked before
 * writing this), so these are hand-rolled, consistent with this project's
 * established "no new dependency for a small date primitive" discipline
 * (the backend's `businessHoursCalculator.ts`/CSV serialization follow the
 * same rule). These are display-only approximations — the backend's own
 * due-date math (including the SLA Worker's own documented flat-warning-
 * offset approximation for business-hours policies) is the source of
 * truth; nothing here is re-derived for any decision, only for rendering.
 */

export type SlaState = "NOT_STARTED" | "RUNNING" | "PAUSED" | "COMPLETED" | "BREACHED" | "CANCELLED" | "NOT_ASSIGNED";

const TERMINAL_STATES: ReadonlySet<SlaState> = new Set(["COMPLETED", "BREACHED", "CANCELLED"]);

export function isTerminalSlaState(state: string): boolean {
  return TERMINAL_STATES.has(state as SlaState);
}

/** `+2h 15m` style, always non-negative — sign/"overdue" framing is the caller's job. */
export function formatDurationMs(ms: number): string {
  const abs = Math.abs(ms);
  const totalMinutes = Math.floor(abs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m`;
  return "< 1m";
}

/** Percent of the response/resolution window elapsed, clamped to [0, 100]. Derived from the due date rather than a separate "started at" timestamp, since `dueAt` already reflects any pause-time extension (Sprint 22's `resume()`). */
export function elapsedPercent(dueAt: string | null, timeMinutes: number, now: Date): number {
  if (!dueAt || timeMinutes <= 0) return 0;
  const remainingMs = new Date(dueAt).getTime() - now.getTime();
  const totalMs = timeMinutes * 60000;
  const pct = 100 - (remainingMs / totalMs) * 100;
  return Math.max(0, Math.min(100, pct));
}

export function formatTimestamp(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export const SLA_STATE_LABEL: Record<string, string> = {
  NOT_STARTED: "Not started",
  RUNNING: "Running",
  PAUSED: "Paused",
  COMPLETED: "Completed",
  BREACHED: "Breached",
  CANCELLED: "Cancelled",
  NOT_ASSIGNED: "No SLA",
};

/**
 * Sprint 23 (SLA UI) — mirrors the backend's `SLA_AT_RISK_LEAD_MINUTES`
 * (support-tickets.repository.ts) so the Ticket Queue's SLA column agrees
 * with its own "At Risk" filter/nav view on what counts as at-risk: a
 * `RUNNING` dimension due within this many minutes. Kept in sync by hand
 * (no shared config between the two apps) — see that constant's doc
 * comment for why this is a fixed-lead-time approximation rather than an
 * exact percent-of-window calculation.
 */
export const SLA_AT_RISK_LEAD_MINUTES = 60;

export function isAtRiskDimension(state: string | null | undefined, dueAt: string | null | undefined, now: Date): boolean {
  if (state !== "RUNNING" || !dueAt) return false;
  return new Date(dueAt).getTime() - now.getTime() <= SLA_AT_RISK_LEAD_MINUTES * 60_000;
}

export const SLA_EVENT_LABEL: Record<string, string> = {
  RESPONSE_WARNING: "Response warning",
  RESPONSE_BREACH: "Response breached",
  RESOLUTION_WARNING: "Resolution warning",
  RESOLUTION_BREACH: "Resolution breached",
  PAUSED: "Paused",
  RESUMED: "Resumed",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};
