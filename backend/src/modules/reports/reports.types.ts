/**
 * PRD §31's seven Phase 1 reports — all computed the same way Sprint 7's
 * dashboards were (development plan §1.9/§7's dashboards.repository.ts
 * doc comment): fetch a filtered set of rows from the master-store
 * `support_ticket_index` once, reduce in application code, never a raw SQL
 * `GROUP BY`. A report differs from a dashboard chart in shape, not
 * mechanism — a report is a table of rows meant to be scanned or exported
 * (PRD §31's own CSV export requirement), where a dashboard is a chart
 * meant to be glanced at; both read the same underlying index.
 */

export interface ReportFilter {
  customerId?: string;
  applicationId?: string;
  statusId?: string;
  priorityId?: string;
  severityId?: string;
  ticketTypeId?: string;
  assigneeId?: string;
  createdFrom?: Date;
  createdTo?: Date;
}

/** Shared by every "breakdown by X" report (Customer/Application/Priority/Severity/Engineer) — the same flag-driven bucketing Sprint 7's `computeKpis()` uses, just grouped per key instead of over the whole filtered set. */
export interface StatusBreakdown {
  total: number;
  open: number;
  inProgress: number;
  resolved: number;
  closed: number;
  reopened: number;
}

export interface TicketSummaryReportRow {
  statusCode: string;
  statusName: string;
  count: number;
}

export interface TicketSummaryReportDto {
  totals: StatusBreakdown;
  rows: TicketSummaryReportRow[];
}

export interface CustomerReportRow extends StatusBreakdown {
  customerId: string;
  customerName: string;
}
export interface CustomerReportDto {
  rows: CustomerReportRow[];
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

export interface EngineerReportRow extends StatusBreakdown {
  /** `null` groups every ticket with no assignee at all — "Unassigned" is a real, reportable bucket (PRD §30's own Support Dashboard KPI treats it the same way), not an entity to look up. */
  assigneeId: string | null;
  assigneeName: string;
}
export interface EngineerReportDto {
  rows: EngineerReportRow[];
}

export interface AgingReportRow {
  ticketId: string;
  ticketNumber: string;
  customerName: string;
  applicationName: string;
  priorityCode: string;
  severityCode: string;
  statusCode: string;
  assigneeName: string | null;
  createdAt: string;
  ageDays: number;
}
export interface AgingReportDto {
  /** Open tickets only (`!isResolved && !isClosed`, same rule as Sprint 7's aging chart), sorted oldest-first. */
  rows: AgingReportRow[];
}

export type ReportKey = "ticket-summary" | "customer" | "application" | "priority" | "severity" | "engineer" | "aging";
