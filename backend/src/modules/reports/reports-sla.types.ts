import { SlaDashboardKpis } from "../dashboards/dashboards.types";

/**
 * Sprint 27 (Reports) — the `reports/sla/*` family the Phase 2 development
 * plan's own §2 sequencing line calls for. Every one of these reads the
 * same master-store `SlaInstanceIndex`/`SupportTicketIndex` tables Sprint
 * 26's dashboards already read (development plan §1.9 / `dashboards.repository.ts`'s
 * own header comment: reduce a filtered, bounded row set in application
 * code, never a raw SQL aggregate) — a report differs from a dashboard KPI
 * in shape (a scannable/exportable table) and in being vendor-side only,
 * not in what it queries or how. `SlaInstanceIndex` has no `applicationId`
 * column (see that entity's own doc comment, and `dashboards.repository.ts`'s
 * `fetchSlaIndexRows()`), so — unlike the Phase 1 Ticket reports, which
 * filter by customer/application/status/priority/severity/ticketType/assignee —
 * this filter is deliberately narrower: customer and priority only.
 */
export interface SlaReportFilter {
  customerId?: string;
  priorityId?: string;
  createdFrom?: Date;
  createdTo?: Date;
}

/**
 * One row per group (customer or priority) — the same `SlaDashboardKpis`
 * shape Sprint 26's dashboards already compute (`computeSlaKpis()`,
 * reused unchanged here), plus the group's own label and a raw instance
 * count so the export isn't just four percentages.
 */
export interface SlaComplianceReportRow extends SlaDashboardKpis {
  key: string;
  label: string;
  totalInstances: number;
}
export interface SlaComplianceReportDto {
  rows: SlaComplianceReportRow[];
}

/**
 * Row-level listing of every SLA instance breached on either dimension in
 * the filtered window (development plan §1.9/Sprint 26's own "per-instance,
 * not per-dimension" breach-counting rule — a row appears once even if both
 * dimensions breached, with both dimensions' own state shown rather than a
 * single collapsed label). `breachedAt` is `updatedAt`, the same documented
 * proxy Sprint 26's breach-trend chart already uses — neither `SlaInstance`
 * nor `SlaInstanceIndex` stores a dedicated "breached at" timestamp.
 */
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

/**
 * Row-level listing of every ticket that has ever been escalated
 * (`support_ticket_index.escalationLevel > 0`). Same documented trade-off
 * as Sprint 26's cross-customer escalation trend (`AddEscalationFieldsToSupportTicketIndex`'s
 * own migration doc comment): a ticket escalated more than once in the
 * filtered window shows only its current level and most recent escalation
 * time, not a full per-event history — that per-event detail exists only
 * in each customer's own tenant store (`TicketEscalation`), which is what
 * the Customer Dashboard's own `escalationsByTriggerType` chart reads
 * instead. Filtered by `lastEscalatedAt` (the meaningful date for "was this
 * ticket escalated in this window"), not the ticket's own creation date.
 */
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
