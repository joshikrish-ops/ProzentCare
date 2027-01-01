/**
 * Sprint 27 (Reports) — mirrors backend/src/modules/reports/reports-sla.types.ts.
 * Kept in its own file, alongside its own service (reportsSla.service.ts),
 * for the same reason the backend module is its own file rather than folded
 * into report.ts/reports.service.ts: a different filter shape (customer +
 * priority only — SlaInstanceIndex has no applicationId/statusId/etc. to
 * filter by) and a different, separately-gated permission (SLA_REPORT_VIEW,
 * not REPORT_VIEW).
 */
export interface SlaReportFilter {
  customerId?: string;
  priorityId?: string;
  createdFrom?: string;
  createdTo?: string;
}

export interface SlaComplianceReportRow {
  key: string;
  label: string;
  totalInstances: number;
  responseCompliancePercent: number | null;
  resolutionCompliancePercent: number | null;
  breached: number;
  atRisk: number;
}
export interface SlaComplianceReportDto {
  rows: SlaComplianceReportRow[];
}

export interface SlaBreachReportRow {
  ticketId: string;
  ticketNumber: string;
  customerName: string;
  priorityCode: string;
  responseState: string;
  resolutionState: string;
  responseDueAt: string | null;
  resolutionDueAt: string | null;
  breachedAt: string;
}
export interface SlaBreachReportDto {
  rows: SlaBreachReportRow[];
}

export interface EscalationReportRow {
  ticketId: string;
  ticketNumber: string;
  customerName: string;
  applicationName: string;
  priorityCode: string;
  escalationLevel: number;
  lastEscalatedAt: string | null;
}
export interface EscalationReportDto {
  rows: EscalationReportRow[];
}

export type SlaReportKey = "compliance-by-customer" | "compliance-by-priority" | "breach" | "escalation";
