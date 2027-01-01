/**
 * Mirrors backend/src/modules/portal-reports/portal-reports.types.ts —
 * Round-3 gap-fix (finding #2, Sprint 17): a small, tenant-scoped subset of
 * the vendor's seven PRD §31 reports (see that backend file's header doc
 * comment for the full "why these five, why dropped Customer/Engineer"
 * reasoning).
 */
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
  rows: AgingReportRow[];
}

export type PortalReportKey = "ticket-summary" | "application" | "priority" | "severity" | "aging";

export interface PortalReportFilter {
  applicationId?: string;
  statusId?: string;
  priorityId?: string;
  severityId?: string;
  ticketTypeId?: string;
  createdFrom?: string;
  createdTo?: string;
}
