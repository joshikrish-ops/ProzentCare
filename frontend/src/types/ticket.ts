/** Mirrors backend/src/modules/tickets/tickets.types.ts's DTO shapes. */

export interface TicketAttachmentDto {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: string;
  /** Round-2 gap-fix (Tier 4 #8 "Comment-level attachments") — set when this file was attached alongside a specific comment/internal note rather than the ticket as a whole; `null` for a plain ticket-level attachment. */
  commentId: string | null;
  createdAt: string;
}

export interface TicketHistoryDto {
  id: string;
  eventType: string;
  description: string;
  actorId: string | null;
  createdAt: string;
}

export interface TicketListItemDto {
  id: string;
  ticketNumber: string;
  applicationName: string;
  moduleName: string | null;
  summary: string;
  ticketTypeName: string;
  priorityCode: string;
  priorityName: string;
  severityCode: string;
  severityName: string;
  statusCode: string;
  statusName: string;
  /** Sprint 6 — PRD §24.4/§25.2 both list "Assigned To" as a visible column; only the resolved display name, never the master-store user id. */
  assignedToName: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Sprint 6 (PRD §20/§21) — one shape for both public comments and internal notes; `isInternal` is what a caller/UI branches on. The customer-portal API never returns an internal row here — that's enforced on the backend's query layer, not by this type. */
export interface TicketCommentDto {
  id: string;
  authorId: string;
  authorName: string;
  authorType: "tenant_user" | "vendor_user";
  isInternal: boolean;
  /** Round-2 gap-fix (Tier 4 #9 "Rich text") — sanitized HTML (backend utils/sanitizeComment.ts's allow-list: b/strong, i/em, u, p, br, ul, ol, li, a), safe to render with `dangerouslySetInnerHTML`. */
  comment: string;
  createdAt: string;
  /** Round-2 gap-fix (Tier 1 #2 "Comment edit") — used to show an "(edited)" marker once this differs from `createdAt`. */
  updatedAt: string;
}

/** The full ticket details DTO — everything the list item has, plus every field and the related collections. */
/** Sprint 23 (SLA UI) — mirrors the backend's `TicketSlaDimensionDto`. */
export interface TicketSlaDimensionDto {
  state: string;
  dueAt: string | null;
  completedAt: string | null;
  timeMinutes: number;
}

export interface TicketSlaEventDto {
  eventType: string;
  threshold: number;
  occurredAt: string;
}

export interface TicketSlaPauseDto {
  pausedAt: string;
  resumedAt: string | null;
  reason: string | null;
}

/** Sprint 23 (SLA UI) — mirrors the backend's `TicketSlaDto`; `null` when the ticket never resolved to an SLA policy. */
export interface TicketSlaDto {
  cycleNumber: number;
  isActive: boolean;
  totalPausedMinutes: number;
  response: TicketSlaDimensionDto;
  resolution: TicketSlaDimensionDto;
  events: TicketSlaEventDto[];
  pauses: TicketSlaPauseDto[];
}

/**
 * Sprint 25 (Automatic Escalation) — mirrors the backend's
 * `TicketEscalationDto`; one row of a ticket's escalation history, covering
 * both the Sprint 24 manual dialog (`triggerType: "MANUAL"`,
 * `escalationRuleId: null`) and this sprint's automatic path.
 */
export type EscalationTriggerType = "SLA_WARNING" | "SLA_BREACH" | "BREACH_DURATION" | "MANUAL";
export type TicketEscalationStatus = "PENDING" | "ACKNOWLEDGED" | "RESOLVED";

export interface TicketEscalationDto {
  id: string;
  triggerType: EscalationTriggerType;
  escalationRuleId: string | null;
  fromSupportLevelId: string | null;
  fromSupportLevelName: string | null;
  toSupportGroupId: string;
  toSupportGroupName: string;
  status: TicketEscalationStatus;
  triggeredAt: string;
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
  escalatedByName: string | null;
  notes: string | null;
}

export interface TicketDto extends TicketListItemDto {
  applicationId: string;
  moduleId: string | null;
  ticketTypeId: string;
  categoryId: string | null;
  categoryName: string | null;
  priorityId: string;
  severityId: string;
  statusId: string;
  description: string;
  expectedResult: string | null;
  actualResult: string | null;
  stepsToReproduce: string | null;
  applicationVersion: string | null;
  environment: string | null;
  browser: string | null;
  operatingSystem: string | null;
  device: string | null;
  businessImpact: string | null;
  usersAffected: number | null;
  customerReference: string | null;
  tags: string | null;
  createdBy: string;
  /** Sprint 6 — the master-store `User.id` behind `assignedToName`; used by the support-side UI to pre-select the current assignee. */
  assignedTo: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  apiReference: string | null;
  databaseReference: string | null;
  errorMessage: string | null;
  logReference: string | null;
  businessProcess: string | null;
  desiredResolutionDate: string | null;
  resolutionSummary: string | null;
  rootCause: string | null;
  correctiveAction: string | null;
  workaround: string | null;
  resolutionVersion: string | null;
  resolvedByName: string | null;
  customerVerification: string | null;
  closureReason: string | null;
  closedByName: string | null;
  reopenReason: string | null;
  reopenedAt: string | null;
  /** Statuses this ticket may move to next; empty on a customer read. */
  allowedStatusIds: string[];
  /** Sent back with workflow actions so a stale screen is rejected. */
  version: number;
  impact: string | null;
  urgency: string | null;
  priorityOverrideReason?: string | null;
  customFields: { code: string; label: string; fieldType: string; value: unknown }[];
  attachments: TicketAttachmentDto[];
  history: TicketHistoryDto[];
  /** Public comments only on the customer portal; public comments AND internal notes on the support side — same field, different backend query. */
  comments: TicketCommentDto[];
  /** Sprint 23 (SLA UI) */
  sla: TicketSlaDto | null;
  /**
   * Sprint 24 (L1/L2/L3) — the ticket's current support tier/team, `null`
   * on every field until it's ever escalated (no automatic initial routing
   * — see backend referenceLookup.ts's `resolveSupportGroupById` doc
   * comment). `escalationLevel` is a running count of manual escalations
   * against this ticket, shown as a quick badge.
   */
  supportLevelId: string | null;
  supportLevelName: string | null;
  supportGroupId: string | null;
  supportGroupName: string | null;
  escalationLevel: number;
  /** Sprint 25 (Automatic Escalation) — every escalation this ticket has ever had, newest first; empty until it's ever escalated. */
  escalations: TicketEscalationDto[];
}

/** PRD §24.3's Create Ticket form dropdowns, fetched in one round trip. Round-3 gap-fix: `statuses` also backs the "My Tickets" list's Status filter. */
export interface TicketFormOptionsDto {
  applications: { id: string; name: string; code: string }[];
  ticketTypes: { id: string; name: string }[];
  priorities: { id: string; code: string; name: string; level: number }[];
  severities: { id: string; code: string; name: string; level: number }[];
  categories: { id: string; name: string; applicationId: string | null }[];
  statuses: { id: string; code: string; name: string; isInitial: boolean; isResolved: boolean; isClosed: boolean }[];
}

export interface TicketModuleOption {
  id: string;
  name: string;
}

export interface StatusChangeDetails {
  resolutionSummary?: string;
  rootCause?: string;
  correctiveAction?: string;
  workaround?: string;
  resolutionVersion?: string;
  closureReason?: string;
  reopenReason?: string;
  /** Recorded with the move; some workflow steps require it. */
  comment?: string;
}
