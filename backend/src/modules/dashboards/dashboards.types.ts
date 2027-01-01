/**
 * PRD §29 (Customer Dashboard), §30 (Support Dashboard), §26.1 (Admin
 * Dashboard) — Sprint 7. Every count/series here is computed, never a
 * hardcoded status/priority name (development plan §4's Phase-2 hook):
 * "Open"/"Resolved"/"Closed" buckets are derived from a status's
 * `isInitial`/`isResolved`/`isClosed` flags, and only "In Progress" and
 * "Reopened" — which the PRD names as always-present default statuses
 * (§14) with no flag combination of their own — key off a status `code`,
 * the same stable machine identifier this codebase already uses for
 * priorities (`P1`/`P2`) and everywhere else `code` exists specifically to
 * be a portable identifier a display `name` is not (see dashboards.service.ts's
 * doc comment for the full reasoning).
 */

export interface DistributionSlice {
  /** Stable key: a status/priority/severity `code`, or an application/assignee id. */
  key: string;
  /** Display label — the status/priority/severity/application/assignee name. */
  label: string;
  count: number;
}

export interface TrendPoint {
  /** `YYYY-MM-DD`, bucketed in application code (never a DB date-truncation function — see repository doc comment). */
  date: string;
  count: number;
}

export interface AgingBucket {
  /** `0-1`, `1-3`, `3-7`, `7-14`, `14+` (days). */
  key: "0-1" | "1-3" | "3-7" | "7-14" | "14+";
  label: string;
  count: number;
}

export interface TicketKpis {
  total: number;
  open: number;
  inProgress: number;
  resolved: number;
  closed: number;
  reopened: number;
}

/**
 * Sprint 26 (Dashboards) — the SLA compliance/breach/at-risk KPI block
 * shared, unchanged in shape, across all three dashboard variants (PRD's
 * own "Customer/Support/Executive" framing maps onto this codebase's
 * existing Customer/Support/Admin three dashboards — see
 * dashboards.service.ts's doc comment for why a fourth "Executive" screen
 * wasn't built). `responseCompliancePercent`/`resolutionCompliancePercent`
 * are the share of SLA cycles that reached their target rather than
 * breaching it, out of every cycle that reached EITHER terminal state
 * (`COMPLETED` or `BREACHED`) in the filtered window — `null`, not `0`,
 * when no cycle has reached a terminal state yet, so an empty dashboard
 * never reads as "0% compliant." `breached`/`atRisk` count SLA *instances*
 * (a ticket with both dimensions breached counts once, not twice).
 */
export interface SlaDashboardKpis {
  responseCompliancePercent: number | null;
  resolutionCompliancePercent: number | null;
  breached: number;
  atRisk: number;
  responseBreached: number;
  resolutionBreached: number;
  /** Cycles whose resolution clock finished in time. */
  completed: number;
  averageResponseMinutes: number | null;
  averageResolutionMinutes: number | null;
}

export interface CustomerDashboardDto {
  kpis: TicketKpis;
  byStatus: DistributionSlice[];
  byPriority: DistributionSlice[];
  bySeverity: DistributionSlice[];
  byApplication: DistributionSlice[];
  trend: TrendPoint[];
  /** Sprint 26 — this tenant's own SLA/escalation picture, read directly from its own `SlaInstance`/`TicketEscalation` rows (no cross-tenant index needed — the caller already IS the one tenant). */
  sla: SlaDashboardKpis;
  slaBreachTrend: TrendPoint[];
  escalatedTickets: number;
  escalationTrend: TrendPoint[];
  /** Only available tenant-side — the master-store cross-customer projection (`support_ticket_index`) has no per-event escalation log to break down by trigger type, see dashboards.repository.ts's doc comment. */
  escalationsByTriggerType: DistributionSlice[];
}

export interface SupportDashboardKpis extends TicketKpis {
  unassigned: number;
  myTickets: number;
  critical: number;
  highPriority: number;
}

export interface SupportDashboardDto {
  kpis: SupportDashboardKpis;
  byPriority: DistributionSlice[];
  bySeverity: DistributionSlice[];
  byApplication: DistributionSlice[];
  engineerWorkload: DistributionSlice[];
  aging: AgingBucket[];
  trend: TrendPoint[];
  /** Sprint 26 — from the master `SlaInstanceIndex`/`SupportTicketIndex` projections (cross-customer, no tenant fan-out); `applicationId` doesn't narrow this section specifically — see dashboards.repository.ts's doc comment for why. */
  sla: SlaDashboardKpis;
  slaBreachTrend: TrendPoint[];
  escalatedTickets: number;
  escalationTrend: TrendPoint[];
  /** Open tickets by the support level they are currently routed to. */
  bySupportLevel: DistributionSlice[];
}

export interface AdminDashboardDto {
  customers: number;
  users: number;
  applications: number;
  openTickets: number;
  closedTickets: number;
  activeSupportUsers: number;
  /** Sprint 26 — whole-platform, no filters, same convention as every other field on this DTO. */
  sla: SlaDashboardKpis;
  escalatedTickets: number;
  bySupportLevel: DistributionSlice[];
}

export interface CustomerDashboardFilter {
  applicationId?: string;
  statusId?: string;
  priorityId?: string;
  severityId?: string;
  createdFrom?: Date;
  createdTo?: Date;
}

export interface SupportDashboardFilter {
  customerId?: string;
  applicationId?: string;
  createdFrom?: Date;
  createdTo?: Date;
}
