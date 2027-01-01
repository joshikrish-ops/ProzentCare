/** Mirrors backend/src/modules/reports/reports.types.ts — PRD §31's seven Phase 1 reports. */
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
  rows: AgingReportRow[];
}

export type ReportKey = "ticket-summary" | "customer" | "application" | "priority" | "severity" | "engineer" | "aging";

export interface ReportFilter {
  customerId?: string;
  applicationId?: string;
  statusId?: string;
  priorityId?: string;
  severityId?: string;
  ticketTypeId?: string;
  assigneeId?: string;
  createdFrom?: string;
  createdTo?: string;
}
