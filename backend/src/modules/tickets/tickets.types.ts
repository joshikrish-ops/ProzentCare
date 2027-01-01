import { EscalationTriggerType } from "../../entities/master/EscalationRule";
import { TicketEscalationStatus } from "../../entities/tenant/TicketEscalation";

export interface CreateTicketInput {
  applicationId: string;
  moduleId?: string;
  ticketTypeId: string;
  categoryId?: string;
  priorityId?: string;
  impact?: "HIGH" | "MEDIUM" | "LOW";
  urgency?: "HIGH" | "MEDIUM" | "LOW";
  priorityOverrideReason?: string;
  customFields?: Record<string, unknown>;
  severityId: string;
  summary: string;
  description: string;
  expectedResult?: string;
  actualResult?: string;
  stepsToReproduce?: string;
  applicationVersion?: string;
  environment?: string;
  browser?: string;
  operatingSystem?: string;
  device?: string;
  businessImpact?: string;
  usersAffected?: number;
  customerReference?: string;
  tags?: string;
  apiReference?: string;
  databaseReference?: string;
  errorMessage?: string;
  logReference?: string;
  businessProcess?: string;
  desiredResolutionDate?: string;
}

export interface TicketAttachmentDto {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: string;
  /** Round-2 gap-fix (Tier 4 #8) — the comment this file was attached alongside, or `null` for a plain ticket-level attachment. */
  commentId: string | null;
  createdAt: Date;
}

export interface TicketHistoryDto {
  id: string;
  eventType: string;
  description: string;
  actorId: string | null;
  createdAt: Date;
}

/** Sprint 6 (PRD §20/§21) — one shape for both public comments and internal notes; `isInternal` is what a caller/UI branches on, not two separate types. The query layer (tickets.repository.ts's `listComments`), not this DTO, is what actually keeps an internal note out of a customer's hands — see TicketComment.ts. */
export interface TicketCommentDto {
  id: string;
  authorId: string;
  authorName: string;
  authorType: "tenant_user" | "vendor_user";
  isInternal: boolean;
  comment: string;
  createdAt: Date;
  /** Round-2 gap-fix (Tier 1 #2 "Comment edit") — lets a UI show "(edited)" when this differs from `createdAt`, without a separate boolean the frontend would have to keep in sync. */
  updatedAt: Date;
}

/** The "My Tickets" list row (PRD §24.4) — resolved names, not raw ids, since the customer portal never sees the master-store ids directly. Also the base row PRD §25.2's cross-customer "Ticket Queue" extends (support-tickets.types.ts). */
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
  /** Sprint 6 — PRD §24.4 and §25.2 both list "Assigned To" as a column customers (not just support staff) can see; only the resolved display name is exposed, never the master-store user id. */
  assignedToName: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Sprint 23 (SLA UI) — one dimension (response or resolution) of a ticket's current/latest `SlaInstance`, shaped for a status badge + countdown + progress bar. `dueAt`/`completedAt` are both nullable: `dueAt` is null once the dimension is `COMPLETED`/`CANCELLED` (nothing left to count down to), `completedAt` is null while still `RUNNING`/`PAUSED`/`NOT_STARTED`. */
export interface TicketSlaDimensionDto {
  state: string;
  dueAt: Date | null;
  completedAt: Date | null;
  timeMinutes: number;
}

/** Sprint 23 — one row of the SLA panel's pause/event timeline. */
export interface TicketSlaEventDto {
  eventType: string;
  threshold: number;
  occurredAt: Date;
}

export interface TicketSlaPauseDto {
  pausedAt: Date;
  resumedAt: Date | null;
  reason: string | null;
}

/**
 * Sprint 23 (SLA UI) — everything the ticket detail screen's SLA panel
 * needs for the ticket's current (or, once closed, most recent) SLA cycle,
 * in one round trip alongside the rest of `TicketDto` rather than a
 * separate endpoint — the same "one DTO, composed once" shape `TicketDto`
 * already uses for attachments/history/comments. `null` when the ticket
 * never resolved to an SLA policy at creation (development plan §21 —
 * `Ticket.slaPolicyId` stays null in exactly this case).
 */
export interface TicketSlaDto {
  cycleNumber: number;
  isActive: boolean;
  totalPausedMinutes: number;
  response: TicketSlaDimensionDto;
  resolution: TicketSlaDimensionDto;
  events: TicketSlaEventDto[];
  pauses: TicketSlaPauseDto[];
}

/** Ticket Details (PRD §24.5) — everything the list row has, plus the full field set, attachments, and timeline. */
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
  /** Sprint 6 — the master-store `User.id` behind `assignedToName`, kept for the support-side UI's own use (pre-selecting the current assignee in a dropdown); harmless to include on the customer-portal DTO too, since it's just an opaque id with no cross-store lookup exposed alongside it. */
  assignedTo: string | null;
  resolvedAt: Date | null;
  closedAt: Date | null;
  // PRD §64.2/§64.3
  apiReference: string | null;
  databaseReference: string | null;
  errorMessage: string | null;
  logReference: string | null;
  businessProcess: string | null;
  desiredResolutionDate: string | null;
  // PRD §64.4/§68 — `rootCause`/`correctiveAction` are sent to the support side only.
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
  reopenedAt: Date | null;
  /** PRD §66 — statuses this ticket may move to next (support side only; empty for a customer read). */
  allowedStatusIds: string[];
  /** Send back with a status change so a stale one is refused. */
  version: number;
  impact: string | null;
  urgency: string | null;
  priorityOverrideReason: string | null;
  customFields: Array<{ code: string; label: string; fieldType: string; value: unknown }>;
  attachments: TicketAttachmentDto[];
  history: TicketHistoryDto[];
  /**
   * Public comments only for a customer-portal read; public comments AND
   * internal notes for a support-side read — the SAME field name and
   * shape either way, because which rows are in it was already decided
   * before this DTO was built (tickets.repository.ts's `listComments`
   * `includeInternal` flag) — see that method's doc comment.
   */
  comments: TicketCommentDto[];
  /** Sprint 23 (SLA UI) — see `TicketSlaDto`'s own doc comment. */
  sla: TicketSlaDto | null;
  /**
   * Sprint 24 (L1/L2/L3) — the ticket's current support tier/team,
   * resolved from `Ticket.supportLevelId`/`supportGroupId` for display on
   * the ticket detail screen (`null` on every field until it's ever
   * escalated — no support routing is assigned at creation, per this
   * sprint's own scoping: automatic initial routing is not part of the
   * plan). `escalationLevel` is the running count of `TicketEscalation`
   * rows against this ticket, a quick badge without a separate query.
   */
  supportLevelId: string | null;
  supportLevelName: string | null;
  supportGroupId: string | null;
  supportGroupName: string | null;
  escalationLevel: number;
  /** Sprint 25 (Automatic Escalation) — every `TicketEscalation` row this ticket has, newest first, for the ticket detail screen's escalation-history list. Empty until the ticket is ever escalated, same "absent rather than an empty-looking section" spirit as `supportGroupName` above. */
  escalations: TicketEscalationDto[];
}

/**
 * Sprint 25 (Automatic Escalation) — one row of a ticket's escalation
 * history, covering both the manual dialog (Sprint 24, `triggerType:
 * "MANUAL"`, `escalationRuleId: null`) and this sprint's automatic path
 * (`triggerType` is whichever `EscalationRule.triggerType` fired it,
 * `escalationRuleId` names which rule). `status`/`acknowledgedAt`/
 * `acknowledgedBy` were written into the schema back in Sprint 19
 * (`TicketEscalation.ts`'s own doc comment already anticipated this) but
 * had no reader or writer until now — see `tickets.service.ts`'s
 * `acknowledgeEscalation()`.
 */
export interface TicketEscalationDto {
  id: string;
  triggerType: EscalationTriggerType;
  escalationRuleId: string | null;
  fromSupportLevelId: string | null;
  fromSupportLevelName: string | null;
  toSupportGroupId: string;
  toSupportGroupName: string;
  status: TicketEscalationStatus;
  escalatedByName: string | null;
  triggeredAt: Date;
  acknowledgedAt: Date | null;
  /** The vendor `User.id` who acknowledged this — a plain id, same "no cross-store name resolution needed here" shape as `TicketHistoryDto.actorId`. */
  acknowledgedBy: string | null;
  notes: string | null;
}

/** `GET /tickets/form-options` — everything the Create Ticket form (PRD §24.3) needs to populate its dropdowns, in one round trip. Also doubles as the customer's own ticket-list Status filter source (Round-3 gap-fix) — a customer never gets `/config/statuses` (vendor/admin-only), so `statuses` rides along here instead. */
export interface TicketFormOptionsDto {
  applications: { id: string; name: string; code: string }[];
  ticketTypes: { id: string; name: string }[];
  priorities: { id: string; code: string; name: string; level: number }[];
  severities: { id: string; code: string; name: string; level: number }[];
  categories: { id: string; name: string; applicationId: string | null }[];
  statuses: { id: string; code: string; name: string; isInitial: boolean; isResolved: boolean; isClosed: boolean }[];
}

/** Sprint 6 — the "Edit" action on Support Ticket Details (PRD §25.3): everything a support user can revise about a ticket's own descriptive content. Deliberately excludes `priorityId`/`severityId`/`statusId`/`assignedTo` — each of those has its own dedicated endpoint (with its own permission and its own history/audit wording), not a silent side effect of a generic edit. */
export interface UpdateTicketFieldsInput {
  impact?: "HIGH" | "MEDIUM" | "LOW" | null;
  urgency?: "HIGH" | "MEDIUM" | "LOW" | null;
  customFields?: Record<string, unknown>;
  ticketTypeId?: string;
  categoryId?: string | null;
  moduleId?: string | null;
  summary?: string;
  description?: string;
  expectedResult?: string | null;
  actualResult?: string | null;
  stepsToReproduce?: string | null;
  applicationVersion?: string | null;
  environment?: string | null;
  browser?: string | null;
  operatingSystem?: string | null;
  device?: string | null;
  businessImpact?: string | null;
  usersAffected?: number | null;
  customerReference?: string | null;
  tags?: string | null;
  apiReference?: string | null;
  databaseReference?: string | null;
  errorMessage?: string | null;
  logReference?: string | null;
  businessProcess?: string | null;
  desiredResolutionDate?: string | null;
}

/** Sprint 6 — one row of PRD §25.2's cross-customer "Ticket Queue", read from the master-store `support_ticket_index` (development plan §1.1) rather than any one tenant store. */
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
  createdAt: Date;
  updatedAt: Date;
  /**
   * Sprint 23 (SLA UI) — the same raw per-dimension state/due-date shape
   * `TicketSlaDto` exposes on the ticket detail screen, denormalized here so
   * the Queue's SLA column can render the same `SlaBadge`/`SlaCountdown`
   * components without a per-row detail fetch. `null` on every field means
   * no SLA policy is attached.
   */
  slaResponseState: string | null;
  slaResolutionState: string | null;
  slaResponseDueAt: Date | null;
  slaResolutionDueAt: Date | null;
}

/** Sprint 6 — the assignment-target dropdown on Support Ticket Details (PRD §25.3's Assign/Reassign actions). */
export interface AssignableUserDto {
  id: string;
  name: string;
  roleName: string;
}

/** Sprint 6 — everything the Support Ticket Details screen's quick actions (Resolve/Close/Reopen) and the generic "Change Status" dropdown need: the full active status list with its workflow flags, never a hardcoded status name (development plan §4). */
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

/** `GET /support/tickets/form-options` — the customer-portal's own TicketFormOptionsDto, plus the vendor-only dropdowns (statuses, assignable users, support groups) the support side additionally needs. */
export interface SupportTicketFormOptionsDto extends TicketFormOptionsDto {
  statuses: StatusOptionDto[];
  assignableUsers: AssignableUserDto[];
  /** Sprint 24 — active support groups only, for the manual-escalation dialog. */
  supportGroups: SupportGroupOptionDto[];
}

/** PRD §64.4/§67/§68 — what accompanies a status change; which field is mandatory depends on the target status. */
export interface StatusChangeDetails {
  /** Kept in the workflow history; some transitions require one. */
  comment?: string;
  customFields?: Record<string, unknown>;
  resolutionSummary?: string;
  rootCause?: string;
  correctiveAction?: string;
  workaround?: string;
  resolutionVersion?: string;
  closureReason?: string;
  reopenReason?: string;
}
