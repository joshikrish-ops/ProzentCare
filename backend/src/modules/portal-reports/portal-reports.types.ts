/**
 * Round-3 gap-fix (finding #2, Sprint 17) — PRD §4's Role/Permission Matrix
 * grants "View Reports" to Customer Admin (✓) and Customer User ("Limited"),
 * but no report-viewing capability existed anywhere on the customer portal.
 * Per the user's "tenant-scoped subset" scoping answer, this is a small
 * subset of the vendor's seven PRD §31 reports (`modules/reports/`) —
 * Ticket Summary, Application, Priority, Severity, Aging — read from the
 * caller's own tenant `Ticket` store directly (never the master-store
 * `support_ticket_index`, which is deliberately cross-customer and has no
 * place in a single tenant's own view). Customer/Engineer reports from the
 * vendor set are deliberately dropped: "Customer" doesn't apply to a caller
 * who only has one customer, and "Engineer" is a vendor operational/
 * staffing concern the PRD doesn't ask a customer to see.
 *
 * "Limited" (Customer User) is given a concrete meaning here, not left as
 * an arbitrary product call: PRD §4 already distinguishes "View Own
 * Tickets" (✓ for every role) from "View Customer Tickets" (✓ for Customer
 * Admin, "-" for Customer User) — so a Customer User's reports are scoped
 * to tickets they themselves created (`createdBy`), while a Customer Admin
 * sees every ticket in their organization's tenant store, mirroring that
 * same existing distinction rather than inventing a new one. See
 * `portal-reports.controller.ts`'s `scopeFor()`.
 */

export interface PortalReportFilter {
  applicationId?: string;
  statusId?: string;
  priorityId?: string;
  severityId?: string;
  ticketTypeId?: string;
  createdFrom?: Date;
  createdTo?: Date;
}

/** Same flag-driven bucketing as the vendor reports' `StatusBreakdown` (development plan §4's Phase-2 hook: derive from `isInitial`/`isResolved`/`isClosed`, never a status name). */
export interface StatusBreakdown {
  total: number;
  open: number;
  inProgress: number;
  resolved: number;
  closed: number;
  reopened: number;
}

export interface TicketSummaryReportRow {
  statusId: string;
  statusName: string;
  count: number;
}
export interface TicketSummaryReportDto {
  totals: StatusBreakdown;
  rows: TicketSummaryReportRow[];
}

export interface ApplicationReportRow extends StatusBreakdown {
  applicationId: string;
  applicationName: string;
}
export interface ApplicationReportDto {
  rows: ApplicationReportRow[];
}

export interface PriorityReportRow extends StatusBreakdown {
  priorityId: string;
  priorityCode: string;
  priorityName: string;
}
export interface PriorityReportDto {
  rows: PriorityReportRow[];
}

export interface SeverityReportRow extends StatusBreakdown {
  severityId: string;
  severityCode: string;
  severityName: string;
}
export interface SeverityReportDto {
  rows: SeverityReportRow[];
}

export interface AgingReportRow {
  ticketId: string;
  ticketNumber: string;
  applicationName: string;
  priorityCode: string;
  severityCode: string;
  statusName: string;
  createdAt: string;
  ageDays: number;
}
export interface AgingReportDto {
  /** Open tickets only (`!isResolved && !isClosed`), sorted oldest-first — same rule as the vendor aging report. */
  rows: AgingReportRow[];
}

export type PortalReportKey = "ticket-summary" | "application" | "priority" | "severity" | "aging";
