/** Mirrors backend/src/modules/tickets/tickets.types.ts's Sprint 6 support-side additions. */
import type { TicketFormOptionsDto } from "./ticket";

/** One row of PRD §25.2's cross-customer "Ticket Queue" (backend's master-store `support_ticket_index`). */
export interface SupportQueueItemDto {
  ticketId: string;
  ticketNumber: string;
  customerId: string;
  customerName: string;
  applicationId: string;
  applicationName: string;
  moduleName: string | null;
  ticketTypeId: string;
  ticketTypeName: string;
  priorityId: string;
  priorityCode: string;
  severityId: string;
  severityCode: string;
  statusId: string;
  statusCode: string;
  assigneeId: string | null;
  assigneeName: string | null;
  summary: string;
  createdAt: string;
  updatedAt: string;
  /** Sprint 23 (SLA UI) — raw per-dimension state/due-date, `null` when no SLA policy is attached. Rendered with the same `SlaBadge`/`SlaCountdown` components as the ticket detail panel. */
  slaResponseState: string | null;
  slaResolutionState: string | null;
  slaResponseDueAt: string | null;
  slaResolutionDueAt: string | null;
}

/** The assignment-target dropdown on Support Ticket Details (PRD §25.3's Assign/Reassign actions). */
export interface AssignableUserDto {
  id: string;
  name: string;
  roleName: string;
}

/** Support Ticket Details' Resolve/Close/Reopen quick actions and the generic Change Status dropdown key off these flags, never a hardcoded status name. */
export interface StatusOptionDto {
  id: string;
  code: string;
  name: string;
  isInitial: boolean;
  isResolved: boolean;
  isClosed: boolean;
}

/** Sprint 24 (L1/L2/L3) — the manual-escalation dialog's target dropdown; `supportLevelName` alongside the group name so a support user can tell L1/L2/L3 teams apart without a second lookup. */
export interface SupportGroupOptionDto {
  id: string;
  name: string;
  supportLevelName: string;
}

/** `GET /support/tickets/form-options` — the portal's own TicketFormOptionsDto plus the vendor-only dropdowns. */
export interface SupportTicketFormOptionsDto extends TicketFormOptionsDto {
  statuses: StatusOptionDto[];
  assignableUsers: AssignableUserDto[];
  /** Sprint 24 — active support groups only, for the manual-escalation dialog. */
  supportGroups: SupportGroupOptionDto[];
}

/** Mirrors backend support-tickets.validation.ts's supportQueueFilterSchema — sent as query params on GET /support/tickets. */
export interface SupportQueueFilterParams {
  page: number;
  pageSize: number;
  sortBy?: string;
  sortDir?: "ASC" | "DESC";
  search?: string;
  customerId?: string;
  applicationId?: string;
  /** Round-2 gap-fix (Tier 1 #4). */
  moduleId?: string;
  statusId?: string;
  priorityId?: string;
  severityId?: string;
  ticketTypeId?: string;
  categoryId?: string;
  assigneeId?: string;
  createdFrom?: string;
  createdTo?: string;
  /** Round-2 gap-fix (Tier 1 #4) — Updated-Date range, distinct from Created-Date above. */
  updatedFrom?: string;
  updatedTo?: string;
  /** Sprint 23 (SLA UI) — the At-Risk queue view; see backend's `SLA_AT_RISK_LEAD_MINUTES` doc comment for what "AT_RISK" means. */
  slaStatus?: "AT_RISK" | "BREACHED" | "NOT_ASSIGNED";
  supportLevelId?: string;
  slaPolicyId?: string;
  escalated?: "true" | "false";
  dueBefore?: string;
}
