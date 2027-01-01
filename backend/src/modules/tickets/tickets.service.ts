import { auditSla } from "../sla/slaAudit";
import { slaNotifier } from "../sla/slaNotifier";
import { AUDIT_ACTIONS } from "../audit/auditLog.types";
import { DataSource, EntityManager, In } from "typeorm";
import { v4 as uuidv4 } from "uuid";
import { AppError } from "../../utils/AppError";
import { buildPaginatedResult, PaginatedResult, PaginationQuery } from "../../utils/pagination";
import { storageProvider, sanitizeFileName } from "../../utils/storage";
import { AppDataSource } from "../../database/data-source";
import { Customer } from "../../entities/master/Customer";
import { User } from "../../entities/master/User";
import { Status } from "../../entities/master/Status";
import { TenantUser } from "../../entities/tenant/TenantUser";
import { SupportLevel } from "../../entities/master/SupportLevel";
import { SupportGroup } from "../../entities/master/SupportGroup";
import { Ticket } from "../../entities/tenant/Ticket";
import { TicketAttachment } from "../../entities/tenant/TicketAttachment";
import { TicketEscalation } from "../../entities/tenant/TicketEscalation";
import { ticketsRepository, TicketListFilter } from "./tickets.repository";
import { ticketNumberService } from "./ticketNumber.service";
import { supportTicketIndexService, excerptDescription } from "./supportTicketIndex.service";
import {
  resolveTicketReferences,
  batchResolveReferences,
  resolveStatusById,
  resolveStatusByCode,
  resolvePriorityById,
  resolveSeverityById,
  resolveSupportGroupById,
  resolveAssignableUser,
} from "./referenceLookup";
import { assertAllowedAttachment, assertContentMatchesType } from "./attachmentPolicy";
import { Workflow } from "../../entities/master/Workflow";
import { SupportTicketIndex } from "../../entities/master/SupportTicketIndex";
import { WorkflowInstance } from "../../entities/tenant/WorkflowInstance";
import type { TriggerSource } from "../../entities/tenant/WorkflowTransitionHistory";
import { loadDefinition, resolveWorkflow } from "../workflow/definition";
import { actorBlockReason, assertTicketVersion, ensureInstance, findTransition, guardBlockReason, pauseFlags, ticketSelectors, writeHistory } from "../workflow/runtime";
import { formsService, loadValues, storeValues } from "../forms/forms.service";
import { priorityMatrixService } from "../priority-matrix/priorityMatrix.service";
import { ticketFacts } from "../workflow/conditions";
import { runTicketHooks, transitionGateReason } from "../workflow/gates";
import { dispatchOutbox, publish } from "../workflow/outbox";
import { autoCloseService } from "../workflow/autoClose.service";
import { sanitizeCommentHtml } from "../../utils/sanitizeComment";
import { applicationsRepository } from "../applications/applications.repository";
import { applicationModulesRepository } from "../application-modules/application-modules.repository";
import { ticketTypesRepository } from "../config/ticketTypes.module";
import { prioritiesRepository } from "../config/priorities.module";
import { severitiesRepository } from "../config/severities.module";
import { categoriesRepository } from "../config/categories.repository";
import { statusesRepository } from "../config/statuses.module";
import {
  CreateTicketInput,
  StatusChangeDetails,
  TicketAttachmentDto,
  TicketCommentDto,
  TicketDto,
  TicketEscalationDto,
  TicketFormOptionsDto,
  TicketHistoryDto,
  TicketListItemDto,
  TicketSlaDto,
  UpdateTicketFieldsInput,
} from "./tickets.types";
import { logger } from "../../config/logger";
import { PERMISSIONS, PermissionCode } from "../../constants/permissions";
import { notificationService } from "../notifications/notification.service";
import { SlaInstance } from "../../entities/tenant/SlaInstance";
import { SlaEvent } from "../../entities/tenant/SlaEvent";
import { SlaPause } from "../../entities/tenant/SlaPause";
import { slaPolicyResolver, ResolvedSla } from "../sla/slaPolicyResolver";
import { slaInstanceRepository } from "../sla/slaInstance.repository";
import { slaInstanceIndexService } from "../sla/slaInstanceIndexService";
import { slaLifecycleService } from "../sla/slaLifecycle.service";
import { EscalationRule, EscalationTriggerType } from "../../entities/master/EscalationRule";
import { supportGroupsRepository } from "../support-groups/support-groups.repository";
import { env } from "../../config/env";

/**
 * Who performed a Sprint 6 mutation — a customer's own TenantUser (public
 * comments only ever come from here on the portal side) or a vendor-side
 * master `User` (every support-side action). Threaded through every
 * mutation method below so `recordChange()` can write one `ticket_history`
 * row and one `audit_logs` row with a real actor name, regardless of which
 * store that actor's own record lives in.
 */
export interface TicketActor {
  id: string;
  name: string;
  type: "tenant_user" | "vendor_user";
  /** Present for vendor users, for checks made deeper than the route (priority override). */
  permissions?: Set<string>;
}

/**
 * Sprint 25 (Automatic Escalation) — the actor recorded for a system-driven
 * `autoEscalateTicket()` mutation. `AuditLog.actorId`/`actorName` are NOT
 * NULL (see AuditLog.ts), so a bare `null` can't flow through `recordChange`
 * the way `TicketHistory.actorId`'s own doc comment anticipates "nullable
 * for a system-generated event" — this sentinel is the same "plain string,
 * no FK" convention every other cross-store actor reference in this file
 * already uses (`TicketActor.id` is never validated against either store),
 * just with a fixed, recognizable value instead of a real user id.
 */
const SYSTEM_ESCALATION_ACTOR: TicketActor = {
  id: "system",
  name: "SLA Escalation Rule",
  type: "vendor_user",
};

/** Sprint 25 (Automatic Escalation) — the notification email/in-app row's human-readable reason, keyed by `TicketEscalation.triggerType`; see `escalateTicket()`'s notification call. */
const ESCALATION_TRIGGER_LABELS: Record<EscalationTriggerType, string> = {
  SLA_WARNING: "an SLA warning",
  SLA_BREACH: "an SLA breach",
  BREACH_DURATION: "a prolonged SLA breach",
  MANUAL: "a manual escalation",
};

/** The actor recorded for transitions the system performs itself (PRD Phase 3 §9.1). */
export const SYSTEM_ACTOR: TicketActor = { id: "system", name: "System", type: "vendor_user" };

const SYSTEM_SOURCES: TriggerSource[] = ["CUSTOMER_REPLY", "ASSIGNMENT", "AUTO_CLOSE", "RULE", "APPROVAL"];

export interface TransitionOptions {
  /** What is driving the change; defaults to the actor (user or customer). */
  source?: TriggerSource;
  /** The ticket version the caller last saw. */
  expectedVersion?: number;
  /** PRD §19 — bypass the transition table and guards. Permissions, mandatory fields and approvals still apply. */
  override?: { reason: string };
}

export interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

/** Route-level middleware already narrowed the caller to *one of* a set of codes (`requireAnyPermission`) for the dynamic Sprint 6 endpoints (assign/reassign, generic status change) — this is the second, exact check once the ticket's own current state is known (e.g. "assign" vs "reassign" depends on whether the ticket is already assigned). Mirrors middleware/permission.middleware.ts's own message shape. */
function requireOneOf(actorPermissions: Set<string>, codes: PermissionCode[]) {
  if (!codes.some((code) => actorPermissions.has(code))) {
    throw AppError.forbidden("FORBIDDEN", `Missing required permission(s): ${codes.join(" or ")}`);
  }
}

/** Every Sprint 6 mutation writes both a `ticket_history` row (the human-readable timeline, PRD §22) and an `audit_logs` row (the compliance record, PRD §33) from the same transaction, per the development plan's Sprint 6 note — this is the one place that pairing happens, so no call site can add one and forget the other. */
async function recordChange(
  ds: DataSource | EntityManager,
  ticket: Ticket,
  eventType: string,
  description: string,
  actor: TicketActor,
  action: string,
  oldValue: string | null,
  newValue: string | null,
  meta: RequestMeta,
): Promise<void> {
  await ticketsRepository.saveHistory(
    ds,
    ticketsRepository.historyRepo(ds).create({
      ticket,
      eventType,
      description,
      actorId: actor.id,
      oldValue,
      newValue,
    }),
  );

  await ticketsRepository.saveAudit(
    ds,
    ticketsRepository.auditRepo(ds).create({
      actorId: actor.id,
      actorName: actor.name,
      action,
      entity: "Ticket",
      entityId: ticket.id,
      oldValue,
      newValue,
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
    }),
  );
}

async function composeListItem(ticket: Ticket, refs: Awaited<ReturnType<typeof batchResolveReferences>>): Promise<TicketListItemDto> {
  const application = refs.applicationMap.get(ticket.applicationId);
  const module = ticket.moduleId ? refs.moduleMap.get(ticket.moduleId) : undefined;
  const ticketType = refs.ticketTypeMap.get(ticket.ticketTypeId);
  const priority = refs.priorityMap.get(ticket.priorityId);
  const severity = refs.severityMap.get(ticket.severityId);
  const status = refs.statusMap.get(ticket.statusId);
  const assignee = ticket.assignedTo ? refs.userMap.get(ticket.assignedTo) : undefined;

  return {
    id: ticket.id,
    ticketNumber: ticket.ticketNumber,
    applicationName: application?.name ?? "Unknown",
    moduleName: module?.name ?? null,
    summary: ticket.summary,
    ticketTypeName: ticketType?.name ?? "Unknown",
    priorityCode: priority?.code ?? "?",
    priorityName: priority?.name ?? "Unknown",
    severityCode: severity?.code ?? "?",
    severityName: severity?.name ?? "Unknown",
    statusCode: status?.code ?? "?",
    statusName: status?.name ?? "Unknown",
    assignedToName: assignee ? `${assignee.firstName} ${assignee.lastName}` : null,
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
  };
}

/**
 * Sprint 23 (SLA UI) — shapes the current/most-recent `SlaInstance` (plus
 * its `SlaEvent`/`SlaPause` history) into the panel-ready `TicketSlaDto`.
 * Reads `findLatestForTicket` (by `cycleNumber`, not `findActiveForTicket`)
 * so a resolved/closed ticket's SLA panel still shows its last cycle
 * rather than going blank the moment `isActive` flips to `false` —
 * see that repository method's own doc comment.
 */
async function buildSlaDto(ds: DataSource | EntityManager, ticketId: string): Promise<TicketSlaDto | null> {
  const instance = await slaInstanceRepository.findLatestForTicket(ds, ticketId);
  if (!instance) return null;

  const [events, pauses] = await Promise.all([
    ds.getRepository(SlaEvent).find({ where: { slaInstance: { id: instance.id } }, order: { occurredAt: "ASC" } }),
    ds.getRepository(SlaPause).find({ where: { slaInstance: { id: instance.id } }, order: { pausedAt: "ASC" } }),
  ]);

  return {
    cycleNumber: instance.cycleNumber,
    isActive: instance.isActive,
    totalPausedMinutes: instance.totalPausedMinutes,
    response: {
      state: instance.responseState,
      dueAt: instance.responseDueAt ?? null,
      completedAt: instance.respondedAt ?? null,
      timeMinutes: instance.responseTimeMinutes,
    },
    resolution: {
      state: instance.resolutionState,
      dueAt: instance.resolutionDueAt ?? null,
      completedAt: instance.resolvedAt ?? null,
      timeMinutes: instance.resolutionTimeMinutes,
    },
    events: events.map((e) => ({ eventType: e.eventType, threshold: e.threshold, occurredAt: e.occurredAt })),
    pauses: pauses.map((p) => ({ pausedAt: p.pausedAt, resumedAt: p.resumedAt ?? null, reason: p.reason ?? null })),
  };
}

/** The display name behind a `resolvedBy`/`closedBy` id — a vendor user, or a customer confirming their own resolution. */
async function actorName(ds: DataSource | EntityManager, id: string | null | undefined): Promise<string | null> {
  if (!id) return null;
  const person =
    (await AppDataSource.getRepository(User).findOne({ where: { id } })) ?? (await ds.getRepository(TenantUser).findOne({ where: { id } }));
  return person ? `${person.firstName} ${person.lastName}` : null;
}

/** The statuses the ticket's own workflow (or, before it has one, the workflow it would get) allows next. */
async function allowedStatusIds(ds: DataSource | EntityManager, ticket: Ticket): Promise<string[]> {
  const instance = await ds.getRepository(WorkflowInstance).findOneBy({ ticketId: ticket.id });
  let versionId = instance?.workflowVersionId;
  if (!versionId) {
    const index = await AppDataSource.getRepository(SupportTicketIndex).findOne({ where: { ticketId: ticket.id } });
    const workflow: Workflow = await resolveWorkflow(ticketSelectors(ticket, index?.customerId ?? ""));
    versionId = workflow.activeVersionId!;
  }
  const definition = await loadDefinition(versionId);
  const from = definition.states.find((s) => s.statusId === ticket.statusId);
  if (!from) return [];
  const targets = new Set(definition.transitions.filter((t) => t.isActive && t.fromStateId === from.id).map((t) => t.toStateId));
  const ids = definition.states.filter((s) => targets.has(s.id)).map((s) => s.statusId);
  const active = await AppDataSource.getRepository(Status).find({ where: { status: "active" } });
  return active.filter((s) => ids.includes(s.id)).map((s) => s.id);
}

/** PRD §67 — a closed ticket is read-only until it is reopened. Internal notes and privileged attachment removal stay available. */
async function assertNotClosed(ticket: Ticket): Promise<void> {
  const status = await resolveStatusById(ticket.statusId);
  if (status.isClosed) throw AppError.badRequest("TICKET_CLOSED", "This ticket is closed. Reopen it before making changes.");
}

async function composeFullDto(
  ds: DataSource | EntityManager,
  ticket: Ticket,
  refs: Awaited<ReturnType<typeof batchResolveReferences>>,
  opts: { includeInternal: boolean },
): Promise<TicketDto> {
  const listItem = await composeListItem(ticket, refs);
  const category = ticket.categoryId ? refs.categoryMap.get(ticket.categoryId) : undefined;

  const [attachments, history, comments, sla, supportLevel, supportGroup, escalations] = await Promise.all([
    ticketsRepository.listAttachments(ds, ticket.id),
    ticketsRepository.listHistory(ds, ticket.id),
    ticketsRepository.listComments(ds, ticket.id, { includeInternal: opts.includeInternal }),
    ticket.slaPolicyId ? buildSlaDto(ds, ticket.id) : Promise.resolve(null),
    // Sprint 24 (L1/L2/L3) — a plain lookup, not `resolveSupportGroupById`'s
    // stricter "must be active" validation: a ticket already routed to a
    // since-deactivated group should still show that group's name on its
    // own detail screen rather than appearing to have none.
    ticket.supportLevelId ? AppDataSource.getRepository(SupportLevel).findOne({ where: { id: ticket.supportLevelId } }) : Promise.resolve(null),
    ticket.supportGroupId ? AppDataSource.getRepository(SupportGroup).findOne({ where: { id: ticket.supportGroupId } }) : Promise.resolve(null),
    // Sprint 25 (Automatic Escalation) — the ticket detail screen's
    // escalation-history list; unlike `supportLevel`/`supportGroup` above
    // (the ticket's *current* routing only), a history row may reference a
    // `fromSupportLevelId`/`toSupportGroupId` from long before the ticket's
    // present state, so those names are resolved separately below rather
    // than reusing this pair.
    ticketsRepository.listEscalations(ds, ticket.id),
  ]);

  // Batch-resolve every distinct support level/group id referenced across
  // this ticket's escalation history in two queries total, the same
  // `batchResolveReferences` spirit used for the rest of this DTO, rather
  // than N+1 lookups per row.
  const escalationLevelIds = [...new Set(escalations.map((e) => e.fromSupportLevelId).filter((v): v is string => Boolean(v)))];
  const escalationGroupIds = [...new Set(escalations.map((e) => e.toSupportGroupId))];
  const [escalationLevels, escalationGroups] = await Promise.all([
    escalationLevelIds.length ? AppDataSource.getRepository(SupportLevel).find({ where: { id: In(escalationLevelIds) } }) : Promise.resolve([]),
    escalationGroupIds.length ? AppDataSource.getRepository(SupportGroup).find({ where: { id: In(escalationGroupIds) } }) : Promise.resolve([]),
  ]);
  const escalationLevelMap = new Map(escalationLevels.map((l) => [l.id, l]));
  const escalationGroupMap = new Map(escalationGroups.map((g) => [g.id, g]));

  const escalationDtos: TicketEscalationDto[] = escalations.map((e) => ({
    escalatedByName: e.escalatedByName ?? null,
    id: e.id,
    triggerType: e.triggerType,
    escalationRuleId: e.escalationRuleId ?? null,
    fromSupportLevelId: e.fromSupportLevelId ?? null,
    fromSupportLevelName: e.fromSupportLevelId ? (escalationLevelMap.get(e.fromSupportLevelId)?.name ?? null) : null,
    toSupportGroupId: e.toSupportGroupId,
    toSupportGroupName: escalationGroupMap.get(e.toSupportGroupId)?.name ?? "Unknown",
    status: e.status,
    triggeredAt: e.triggeredAt,
    acknowledgedAt: e.acknowledgedAt ?? null,
    acknowledgedBy: e.acknowledgedBy ?? null,
    notes: e.notes ?? null,
  }));

  const attachmentDtos: TicketAttachmentDto[] = attachments.map((a) => ({
    id: a.id,
    fileName: a.fileName,
    mimeType: a.mimeType,
    sizeBytes: a.sizeBytes,
    uploadedBy: a.uploadedBy,
    commentId: a.commentId ?? null,
    createdAt: a.createdAt,
  }));

  // Round-3 gap-fix — mirrors `listComments`'s `includeInternal` filtering
  // (§21 "Customers must never receive internal notes"). Before this fix,
  // `internal_note_added/edited/deleted` rows reached a customer-portal
  // read unfiltered: no note *content* leaked (history only ever carries a
  // fixed description string, e.g. "Internal note added"), but the mere
  // *existence* of a note did. Filtered at the query-result layer, same as
  // comments, rather than trusting every future caller to filter it in the
  // frontend.
  const visibleHistory = opts.includeInternal ? history : history.filter((h) => !h.eventType.startsWith("internal_"));

  const historyDtos: TicketHistoryDto[] = visibleHistory.map((h) => ({
    id: h.id,
    eventType: h.eventType,
    description: h.description,
    actorId: h.actorId ?? null,
    createdAt: h.createdAt,
  }));

  const commentDtos: TicketCommentDto[] = comments.map((c) => ({
    id: c.id,
    authorId: c.authorId,
    authorName: c.authorName,
    authorType: c.authorType,
    isInternal: c.isInternal,
    // Round-2 gap-fix (Tier 4 #9 "Rich text") — sanitized again at *read*
    // time, not just on create/edit: every comment stored before this
    // sprint shipped went in as raw, un-sanitized plain text (the frontend
    // used to render it inert via `whitespace-pre-wrap`, a text node). Now
    // that the frontend renders `comment` via `dangerouslySetInnerHTML` to
    // support rich text, a legacy row containing something like
    // `<img src=x onerror=...>` would otherwise become a live stored-XSS
    // payload the moment this ships — re-sanitizing here closes that gap
    // for every row ever written, without a data migration.
    comment: sanitizeCommentHtml(c.comment),
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  }));

  return {
    ...listItem,
    applicationId: ticket.applicationId,
    moduleId: ticket.moduleId ?? null,
    ticketTypeId: ticket.ticketTypeId,
    categoryId: ticket.categoryId ?? null,
    categoryName: category?.name ?? null,
    priorityId: ticket.priorityId,
    severityId: ticket.severityId,
    statusId: ticket.statusId,
    description: ticket.description,
    expectedResult: ticket.expectedResult ?? null,
    actualResult: ticket.actualResult ?? null,
    stepsToReproduce: ticket.stepsToReproduce ?? null,
    applicationVersion: ticket.applicationVersion ?? null,
    environment: ticket.environment ?? null,
    browser: ticket.browser ?? null,
    operatingSystem: ticket.operatingSystem ?? null,
    device: ticket.device ?? null,
    businessImpact: ticket.businessImpact ?? null,
    usersAffected: ticket.usersAffected ?? null,
    customerReference: ticket.customerReference ?? null,
    tags: ticket.tags ?? null,
    createdBy: ticket.createdBy,
    assignedTo: ticket.assignedTo ?? null,
    resolvedAt: ticket.resolvedAt ?? null,
    closedAt: ticket.closedAt ?? null,
    apiReference: ticket.apiReference ?? null,
    databaseReference: ticket.databaseReference ?? null,
    errorMessage: ticket.errorMessage ?? null,
    logReference: ticket.logReference ?? null,
    businessProcess: ticket.businessProcess ?? null,
    desiredResolutionDate: ticket.desiredResolutionDate ?? null,
    resolutionSummary: ticket.resolutionSummary ?? null,
    rootCause: opts.includeInternal ? (ticket.rootCause ?? null) : null,
    correctiveAction: opts.includeInternal ? (ticket.correctiveAction ?? null) : null,
    workaround: ticket.workaround ?? null,
    resolutionVersion: ticket.resolutionVersion ?? null,
    resolvedByName: await actorName(ds, ticket.resolvedBy),
    customerVerification: ticket.customerVerification ?? null,
    closureReason: ticket.closureReason ?? null,
    closedByName: await actorName(ds, ticket.closedBy),
    reopenReason: ticket.reopenReason ?? null,
    reopenedAt: ticket.reopenedAt ?? null,
    allowedStatusIds: opts.includeInternal ? await allowedStatusIds(ds, ticket) : [],
    version: ticket.version,
    impact: ticket.impact ?? null,
    urgency: ticket.urgency ?? null,
    priorityOverrideReason: opts.includeInternal ? (ticket.priorityOverrideReason ?? null) : null,
    customFields: await formsService.ticketValues(ds as DataSource, ticket.id, !opts.includeInternal),
    attachments: attachmentDtos,
    history: historyDtos,
    comments: commentDtos,
    sla,
    supportLevelId: ticket.supportLevelId ?? null,
    supportLevelName: supportLevel?.name ?? null,
    supportGroupId: ticket.supportGroupId ?? null,
    supportGroupName: supportGroup?.name ?? null,
    escalationLevel: ticket.escalationLevel,
    escalations: escalationDtos,
  };
}

function referenceIdsFor(tickets: Ticket[]) {
  return {
    applicationIds: tickets.map((t) => t.applicationId),
    moduleIds: tickets.map((t) => t.moduleId).filter((v): v is string => Boolean(v)),
    ticketTypeIds: tickets.map((t) => t.ticketTypeId),
    categoryIds: tickets.map((t) => t.categoryId).filter((v): v is string => Boolean(v)),
    priorityIds: tickets.map((t) => t.priorityId),
    severityIds: tickets.map((t) => t.severityId),
    statusIds: tickets.map((t) => t.statusId),
  };
}

function assigneeIdsFor(tickets: Ticket[]) {
  return tickets.map((t) => t.assignedTo).filter((v): v is string => Boolean(v));
}

function storageKeyFor(customer: Customer, ticketId: string, attachmentId: string, originalName: string): string {
  return `tenants/${customer.tenantKey}/tickets/${ticketId}/${attachmentId}-${sanitizeFileName(originalName)}`;
}

/**
 * Round-2 gap-fix (Tier 2 #5) — `actor`/`meta` (rather than a bare
 * `actorId`) so this can call `recordChange()` per file instead of writing
 * `ticket_history` directly, giving attachment uploads the same
 * `audit_logs` row (with IP/User-Agent) every other ticket mutation already
 * gets. Called both from `create()`'s transaction (`ds` is that
 * transaction's `EntityManager`) and from `addAttachments()` (`ds` is the
 * plain tenant `DataSource`, not wrapped in a transaction — unchanged from
 * before this gap-fix) — `recordChange()` itself accepts either.
 */
async function persistAttachments(
  ds: DataSource | EntityManager,
  customer: Customer,
  ticket: Ticket,
  files: Express.Multer.File[],
  actor: TicketActor,
  meta: RequestMeta,
  commentId?: string | null,
): Promise<void> {
  for (const file of files) {
    assertAllowedAttachment(file.originalname, file.size);
      assertContentMatchesType(file.originalname, file.buffer);
  }

  for (const file of files) {
    // The storage key embeds the attachment's own id (for a collision-proof
    // path per PRD §23), but `storage_key` is NOT NULL — there's no
    // "insert first, patch the key in after" step available the way there
    // is for, say, a nullable field. So the id is generated here in app
    // code (the same uuidv4() UuidEntity itself uses via @BeforeInsert;
    // passing it explicitly on `create()` just skips that hook, it doesn't
    // fight it) and the key is computed *before* the one and only insert.
    const attachmentId = uuidv4();
    const key = storageKeyFor(customer, ticket.id, attachmentId, file.originalname);
    await storageProvider.save(key, file.buffer);

    const attachment = ticketsRepository.attachmentsRepo(ds).create({
      id: attachmentId,
      ticket,
      fileName: file.originalname,
      storageKey: key,
      mimeType: assertContentMatchesType(file.originalname, file.buffer),
      sizeBytes: file.size,
      uploadedBy: actor.id,
      // Round-2 gap-fix (Tier 4 #8) — see TicketAttachment.ts's doc comment.
      commentId: commentId ?? null,
    } as TicketAttachment);
    await ticketsRepository.saveAttachment(ds, attachment);

    // Round-2 gap-fix (Tier 2 #5) — was a direct `saveHistory()` call (no
    // `audit_logs` row); now paired the same way every other mutation is,
    // via `recordChange()`. One call per file, mirroring how
    // `deleteAttachment` below already records one event per attachment.
    await recordChange(ds, ticket, "attachment_uploaded", `Attachment "${file.originalname}" uploaded`, actor, "TICKET_ATTACHMENT_UPLOADED", null, file.originalname, meta);
  }
}

export const ticketsService = {
  /** The latest SLA cycle, or null when no policy applied. */
  async getSla(ds: DataSource, ticketId: string): Promise<TicketSlaDto | null> {
    if (!(await ticketsRepository.findById(ds, ticketId))) throw AppError.notFound("TICKET_NOT_FOUND", "Ticket not found");
    return buildSlaDto(ds, ticketId);
  },

  /** Every SLA cycle, newest first; a reopened ticket has more than one. */
  async getSlaHistory(ds: DataSource, ticketId: string) {
    if (!(await ticketsRepository.findById(ds, ticketId))) throw AppError.notFound("TICKET_NOT_FOUND", "Ticket not found");
    const cycles = await ds.getRepository(SlaInstance).find({ where: { ticket: { id: ticketId } }, order: { cycleNumber: "DESC" } });
    return cycles.map((c) => ({
      cycleNumber: c.cycleNumber,
      isActive: c.isActive,
      responseState: c.responseState,
      responseDueAt: c.responseDueAt ?? null,
      respondedAt: c.respondedAt ?? null,
      resolutionState: c.resolutionState,
      resolutionDueAt: c.resolutionDueAt ?? null,
      resolvedAt: c.resolvedAt ?? null,
      totalPausedMinutes: c.totalPausedMinutes,
    }));
  },

  async list(ds: DataSource, query: PaginationQuery, filter: TicketListFilter): Promise<PaginatedResult<TicketListItemDto>> {
    const { items, total } = await ticketsRepository.list(ds, query, filter);
    const refs = await batchResolveReferences(referenceIdsFor(items), assigneeIdsFor(items));
    const dtos = await Promise.all(items.map((t) => composeListItem(t, refs)));
    return buildPaginatedResult(dtos, total, query.page, query.pageSize);
  },

  /**
   * `includeInternal` defaults to `false` (the customer-portal caller's
   * requirement) — the support-side controller is the only caller that ever
   * passes `true`, explicitly, at each call site, rather than this
   * defaulting the other way and relying on every future caller to
   * remember to opt OUT of seeing internal notes.
   */
  async getById(ds: DataSource, id: string, opts: { includeInternal: boolean } = { includeInternal: false }): Promise<TicketDto> {
    const ticket = await ticketsRepository.findById(ds, id);
    if (!ticket) throw AppError.notFound("TICKET_NOT_FOUND", "Ticket not found");
    const refs = await batchResolveReferences(referenceIdsFor([ticket]), assigneeIdsFor([ticket]));
    return composeFullDto(ds, ticket, refs, opts);
  },

  async create(
    ds: DataSource,
    customer: Customer,
    input: CreateTicketInput,
    files: Express.Multer.File[],
    actor: TicketActor,
    meta: RequestMeta,
  ): Promise<TicketDto> {
    // Validate every attachment BEFORE anything is written, so a bad file
    // in the batch never leaves a half-created ticket behind.
    for (const file of files) {
      assertAllowedAttachment(file.originalname, file.size);
      assertContentMatchesType(file.originalname, file.buffer);
    }

    // PRD Phase 3 §10B — the matrix sets the priority before the SLA is selected.
    const matrixPriority = await priorityMatrixService.priorityFor(customer.id, input.impact, input.urgency);
    let overrideReason: string | null = null;
    if (matrixPriority) {
      const wantsOther = actor.type === "vendor_user" && input.priorityId && input.priorityId !== matrixPriority.id && input.priorityOverrideReason;
      if (wantsOther && !actor.permissions?.has(PERMISSIONS.PRIORITY_OVERRIDE)) {
        throw AppError.forbidden("FORBIDDEN", `Missing required permission(s): ${PERMISSIONS.PRIORITY_OVERRIDE}`);
      }
      if (wantsOther) overrideReason = input.priorityOverrideReason!;
      else input = { ...input, priorityId: matrixPriority.id };
    } else if ((await priorityMatrixService.effective(customer.id)).enabled) {
      throw AppError.badRequest("IMPACT_URGENCY_REQUIRED", "Choose the impact and urgency");
    }
    if (!input.priorityId) throw AppError.badRequest("PRIORITY_REQUIRED", "Priority is required");

    const refs = await resolveTicketReferences({ ...input, priorityId: input.priorityId! });
    const custom = await formsService.validate(
      "CREATE",
      { customerId: customer.id, applicationId: refs.application.id, ticketTypeId: refs.ticketType.id, categoryId: refs.category?.id ?? null },
      input.customFields ?? {},
      { ...input, statusId: refs.initialStatus.id, userRole: actor.type },
      {},
      actor.type === "tenant_user",
    );
    const ticketNumber = await ticketNumberService.next();

    // Sprint 21 SLA Engine (development plan §2): resolve which active
    // `SlaPolicy` (if any) applies to this ticket's scope/priority and
    // compute its due dates, *before* opening the tenant transaction below
    // — same "separate connection, runs outside the transaction it feeds
    // into" shape as `ticketNumberService.next()` just above, since this is
    // a master-store read. Wrapped in try/catch so a resolution failure
    // (e.g. a misconfigured calendar) never blocks ticket creation itself —
    // the same "side-effect never blocks the primary mutation" discipline
    // Sprint 8 established for notifications: a ticket with no SLA
    // attached is a visible, fixable gap; a ticket that fails to create at
    // all because SLA math threw is a much worse failure mode.
    const slaStartAt = new Date();
    let resolvedSla: ResolvedSla | null = null;
    try {
      resolvedSla = await slaPolicyResolver.resolve(
        {
          customerId: customer.id,
          applicationId: refs.application.id,
          ticketTypeId: refs.ticketType.id,
          severityId: refs.severity.id,
          priorityId: refs.priority.id,
        },
        slaStartAt,
      );
    } catch (err) {
      logger.error("SLA policy resolution failed — ticket will be created without an SLA attached", {
        customerId: customer.id,
        applicationId: refs.application.id,
        error: err instanceof Error ? err.message : err,
      });
      resolvedSla = null;
    }

    // The ticket row, its "created" history event, and any attachments must
    // land in the tenant store together or not at all — without this, a
    // transient failure partway through (e.g. a disk-full error persisting
    // the second of two attachments) would leave a half-created ticket
    // committed and visible, while the customer's client only sees the 500
    // and has no idea the ticket exists (found during Sprint 5's own
    // regression pass: a failed attachment write left exactly this kind of
    // orphan behind). `ticketNumberService.next()` deliberately runs
    // *outside* this transaction — it's a separate connection (the master
    // store) doing its own row-locked increment, so it can't participate
    // anyway; a number consumed by a ticket creation that then fails to
    // commit here is simply a gap in the sequence, which the PRD's
    // "sequential, searchable" requirement tolerates (it does not require
    // *gapless*).
    const { ticket, slaInstance: savedSlaInstance } = await ds.transaction(async (manager) => {
      let t = ticketsRepository.repo(manager).create({
        ticketNumber,
        applicationId: refs.application.id,
        moduleId: refs.module?.id ?? null,
        ticketTypeId: refs.ticketType.id,
        categoryId: refs.category?.id ?? null,
        priorityId: refs.priority.id,
        severityId: refs.severity.id,
        statusId: refs.initialStatus.id,
        summary: input.summary,
        description: input.description,
        expectedResult: input.expectedResult ?? null,
        actualResult: input.actualResult ?? null,
        stepsToReproduce: input.stepsToReproduce ?? null,
        applicationVersion: input.applicationVersion ?? null,
        environment: input.environment ?? null,
        browser: input.browser ?? null,
        operatingSystem: input.operatingSystem ?? null,
        device: input.device ?? null,
        businessImpact: input.businessImpact ?? null,
        usersAffected: input.usersAffected ?? null,
        customerReference: input.customerReference ?? null,
        tags: input.tags ?? null,
        apiReference: input.apiReference ?? null,
        databaseReference: input.databaseReference ?? null,
        errorMessage: input.errorMessage ?? null,
        logReference: input.logReference ?? null,
        businessProcess: input.businessProcess ?? null,
        desiredResolutionDate: input.desiredResolutionDate ?? null,
        createdBy: actor.id,
        impact: input.impact ?? null,
        urgency: input.urgency ?? null,
        priorityOverrideReason: overrideReason,
        // Sprint 21 SLA Engine — set together with the ticket's own insert
        // (not a follow-up UPDATE) since `resolvedSla` is already known by
        // this point. `null` on all three when no policy resolved, which
        // `Ticket.ts`'s own doc comment allows for exactly this case.
        slaPolicyId: resolvedSla?.slaPolicyId ?? null,
        slaResponseState: resolvedSla ? "NOT_STARTED" : "NOT_ASSIGNED",
        slaResolutionState: resolvedSla ? "NOT_STARTED" : "NOT_ASSIGNED",
      });
      t = await ticketsRepository.save(manager, t);
      await storeValues(manager, t.id, custom.values, custom.versionId);
      if (overrideReason) await recordChange(manager, t, "internal_routing", `Priority set by override: ${overrideReason}`.slice(0, 255), actor, "PRIORITY_OVERRIDDEN", matrixPriority!.name, refs.priority.name, meta);

      // Round-2 gap-fix (Tier 2 #5) — was a direct `saveHistory()` call (no
      // `audit_logs` row, so PRD §33's required IP/User-Agent fields never
      // existed for ticket creation); now goes through the same
      // `recordChange()` every other mutation uses.
      await recordChange(manager, t, "created", `Ticket ${t.ticketNumber} created`, actor, "TICKET_CREATED", null, null, meta);
      await publish(manager, customer.id, "TICKET_CREATED", t.id, { actorId: actor.id });

      if (files.length > 0) {
        await persistAttachments(manager, customer, t, files, actor, meta);
      }

      // Sprint 21 SLA Engine — snapshot the resolved policy/version/rule
      // into a new `SlaInstance` (cycle 1: this is always a brand-new
      // ticket) in the same transaction as the ticket row itself, so the
      // two can never land separately (an `SlaInstance` without its ticket,
      // or vice versa). Skipped entirely when no policy resolved — there is
      // nothing to snapshot, and `Ticket.slaPolicyId` staying `null` is
      // itself the "no SLA" signal (see the create() call above).
      let slaInstance: SlaInstance | null = null;
      if (resolvedSla) {
        const newSlaInstance = slaInstanceRepository.repo(manager).create({
          ticket: t,
          cycleNumber: 1,
          slaPolicyId: resolvedSla.slaPolicyId,
          slaPolicyVersionId: resolvedSla.slaPolicyVersionId,
          priorityIdAtCreation: refs.priority.id,
          responseTimeMinutes: resolvedSla.responseTimeMinutes,
          resolutionTimeMinutes: resolvedSla.resolutionTimeMinutes,
          responseDueAt: resolvedSla.responseDueAt,
          resolutionDueAt: resolvedSla.resolutionDueAt,
          calculationMode: resolvedSla.calculationMode,
          businessCalendarId: resolvedSla.businessCalendarId,
          isActive: true,
        } as SlaInstance);
        slaInstance = await slaInstanceRepository.save(manager, newSlaInstance);
      }

      return { ticket: t, slaInstance };
    });

    // Development plan §1.1: "every ticket write also writes/updates its
    // row in the master-store support ticket index ... build this as an
    // explicit, retryable step from the very first ticket-creation
    // endpoint." Best-effort — see supportTicketIndex.service.ts for why
    // this never fails the request.
    await supportTicketIndexService.upsert({
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      customerId: customer.id,
      customerName: customer.name,
      applicationId: refs.application.id,
      applicationName: refs.application.name,
      moduleId: refs.module?.id ?? null,
      moduleName: refs.module?.name ?? null,
      categoryId: ticket.categoryId ?? null,
      ticketTypeId: refs.ticketType.id,
      ticketTypeName: refs.ticketType.name,
      priorityId: refs.priority.id,
      priorityCode: refs.priority.code,
      severityId: refs.severity.id,
      severityCode: refs.severity.code,
      statusId: refs.initialStatus.id,
      statusCode: refs.initialStatus.code,
      summary: ticket.summary,
      // Round-2 gap-fix (Tier 4 #10).
      descriptionExcerpt: excerptDescription(ticket.description),
      slaPolicyId: resolvedSla?.slaPolicyId ?? null,
    });
    if (!resolvedSla) await slaNotifier.onNoPolicy(customer, ticket);

    // Sprint 21 SLA Engine — same "explicit, retryable, best-effort"
    // master-store projection step as the support ticket index just above,
    // for the same development-plan §1.1/§1.2 reason: Sprint 22's SLA
    // worker needs one cross-customer query surface, not one tenant
    // connection open per evaluation cycle. Skipped when no policy
    // resolved — there is no `SlaInstance` to project.
    if (resolvedSla && savedSlaInstance) {
      await slaInstanceIndexService.upsert({
        slaInstanceId: savedSlaInstance.id,
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        customerId: customer.id,
        customerName: customer.name,
        slaPolicyId: resolvedSla.slaPolicyId,
        slaPolicyVersionId: resolvedSla.slaPolicyVersionId,
        priorityId: refs.priority.id,
        priorityCode: refs.priority.code,
        responseState: "NOT_STARTED",
        resolutionState: "NOT_STARTED",
        responseDueAt: resolvedSla.responseDueAt,
        resolutionDueAt: resolvedSla.resolutionDueAt,
        responseTargetMinutes: resolvedSla.responseTimeMinutes,
        resolutionTargetMinutes: resolvedSla.resolutionTimeMinutes,
        isActive: true,
      });
      await auditSla(AUDIT_ACTIONS.SLA_ASSIGNED, ticket.id, { ticketNumber: ticket.ticketNumber, slaPolicyId: resolvedSla.slaPolicyId });

      // Sprint 22 (SLA Lifecycle) — Sprint 21 deliberately left a brand-new
      // instance's states at `NOT_STARTED` ("Sprint 22 owns transitioning
      // them onward"); this is that transition, applied immediately since
      // the due dates just resolved above are already counting down from
      // `slaStartAt`. Best-effort like every other SLA side-effect here —
      // a failure leaves the instance at `NOT_STARTED` (a visible,
      // reconcilable gap the worker's own future reconciliation tooling can
      // pick up), never blocks ticket creation itself.
      try {
        await slaLifecycleService.start(ds, ticket.id, savedSlaInstance);
        await auditSla(AUDIT_ACTIONS.SLA_STARTED, ticket.id, { ticketNumber: ticket.ticketNumber });
        await slaNotifier.notify(customer, ticket, "started");
      } catch (err) {
        logger.error("SLA instance failed to start after ticket creation", {
          ticketId: ticket.id,
          slaInstanceId: savedSlaInstance.id,
          error: err instanceof Error ? err.message : err,
        });
      }
    }

    logger.info("Ticket created", {
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      customerId: customer.id,
      actorId: actor.id,
      slaPolicyId: resolvedSla?.slaPolicyId ?? null,
    });

    // PRD US-031 (Sprint 8) — best-effort, never fails ticket creation itself.
    await notificationService.onTicketCreated(ds, customer, ticket, actor.id);

    // Pin the ticket to its workflow version now (PRD Phase 3 §8.3).
    try {
      await ensureInstance(ds, customer.id, ticket);
    } catch (err) {
      logger.error("Workflow instance creation failed; it will be retried on first use", { ticketId: ticket.id, error: err instanceof Error ? err.message : err });
    }
    await runTicketHooks(ds, customer, ticket.id, "TICKET_CREATED");
    await dispatchOutbox(ds, customer);

    const created = (await ticketsRepository.findById(ds, ticket.id))!;
    const freshRefs = await batchResolveReferences(referenceIdsFor([created]), assigneeIdsFor([created]));
    return composeFullDto(ds, created, freshRefs, { includeInternal: false });
  },

  /**
   * `commentId`, when given (Round-2 gap-fix, Tier 4 #8), links the
   * uploaded file(s) to a specific comment instead of leaving them as
   * plain ticket-level attachments — validated here to actually belong to
   * this ticket, so a caller can't attach a file to some other ticket's
   * comment id by guessing. `actor`/`meta` (Round-2 gap-fix, Tier 2 #5) let
   * `persistAttachments()` write a real `audit_logs` row per file — see
   * that function's doc comment.
   */
  async addAttachments(
    ds: DataSource,
    customer: Customer,
    ticketId: string,
    files: Express.Multer.File[],
    actor: TicketActor,
    meta: RequestMeta,
    commentId?: string | null,
    // Round-2 gap-fix (New Gap 13): the vendor-side caller (which can see
    // internal notes) passes `true` here; the customer-portal caller keeps
    // this method's original default of `false` by omitting it.
    opts: { includeInternal?: boolean } = {},
  ): Promise<TicketDto> {
    const ticket = await ticketsRepository.findById(ds, ticketId);
    if (!ticket) throw AppError.notFound("TICKET_NOT_FOUND", "Ticket not found");
    await assertNotClosed(ticket);
    if (files.length === 0) throw AppError.badRequest("NO_FILES", "No files were uploaded");

    if (commentId) {
      const comment = await ticketsRepository.findCommentById(ds, ticketId, commentId);
      if (!comment) throw AppError.badRequest("COMMENT_NOT_FOUND", "That comment does not belong to this ticket");
    }

    await persistAttachments(ds, customer, ticket, files, actor, meta, commentId);

    const refs = await batchResolveReferences(referenceIdsFor([ticket]), assigneeIdsFor([ticket]));
    return composeFullDto(ds, ticket, refs, { includeInternal: opts.includeInternal ?? false });
  },

  async listAttachments(ds: DataSource, ticketId: string): Promise<TicketAttachmentDto[]> {
    const ticket = await ticketsRepository.findById(ds, ticketId);
    if (!ticket) throw AppError.notFound("TICKET_NOT_FOUND", "Ticket not found");
    const attachments = await ticketsRepository.listAttachments(ds, ticketId);
    return attachments.map((a) => ({
      id: a.id,
      fileName: a.fileName,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
      uploadedBy: a.uploadedBy,
      commentId: a.commentId ?? null,
      createdAt: a.createdAt,
    }));
  },

  async downloadAttachment(ds: DataSource, ticketId: string, attachmentId: string): Promise<{ fileName: string; mimeType: string; data: Buffer }> {
    const attachment = await ticketsRepository.findAttachmentById(ds, ticketId, attachmentId);
    if (!attachment) throw AppError.notFound("ATTACHMENT_NOT_FOUND", "Attachment not found");
    const data = await storageProvider.read(attachment.storageKey);
    return { fileName: attachment.fileName, mimeType: attachment.mimeType, data };
  },

  /**
   * PRD gap-fix (§23 "Delete where permitted", §44 `DELETE
   * /tickets/:id/attachments/:attachmentId`) — the `ATTACHMENT_DELETE`
   * permission existed since Sprint 2's seed but nothing ever implemented
   * it. `restrictToUploaderId`, when given, is the customer-portal
   * caller's own restriction (their own uploads only — see
   * tickets.controller.ts); the support-side caller (gated by the
   * `ATTACHMENT_DELETE` permission itself, see
   * support-tickets.controller.ts) omits it and may delete any attachment
   * on a ticket in their queue. The underlying file is removed
   * best-effort — a storage error still lets the (now orphaned-on-disk)
   * row disappear from the ticket rather than leaving a delete request
   * stuck behind a transient disk error, the same "a side effect must
   * never block the primary action" posture `supportTicketIndexService`
   * and `notificationService` already established.
   */
  async deleteAttachment(
    ds: DataSource,
    ticketId: string,
    attachmentId: string,
    actor: TicketActor,
    meta: RequestMeta,
    opts: { restrictToUploaderId?: string } = {},
  ): Promise<void> {
    const attachment = await ticketsRepository.findAttachmentById(ds, ticketId, attachmentId);
    if (!attachment) throw AppError.notFound("ATTACHMENT_NOT_FOUND", "Attachment not found");
    if (opts.restrictToUploaderId && attachment.uploadedBy !== opts.restrictToUploaderId) {
      throw AppError.forbidden("NOT_ATTACHMENT_OWNER", "You can only delete an attachment you uploaded yourself");
    }

    const ticket = attachment.ticket;
    const fileName = attachment.fileName;
    if (opts.restrictToUploaderId) await assertNotClosed(ticket);

    await ds.transaction(async (manager) => {
      await ticketsRepository.removeAttachment(manager, attachment);
      await recordChange(manager, ticket, "attachment_deleted", `Attachment "${fileName}" deleted`, actor, "TICKET_ATTACHMENT_DELETED", fileName, null, meta);
    });

    try {
      await storageProvider.delete(attachment.storageKey);
    } catch (err) {
      logger.error("Failed to delete attachment file from storage", { attachmentId, storageKey: attachment.storageKey, error: err instanceof Error ? err.message : err });
    }
  },

  /** PRD §24.3's Create Ticket form dropdowns — active reference data only, in one round trip (see tickets.types.ts's TicketFormOptionsDto). */
  async getFormOptions(): Promise<TicketFormOptionsDto> {
    const [applications, ticketTypes, priorities, severities, categories, statuses] = await Promise.all([
      applicationsRepository.list({ page: 1, pageSize: 500, sortDir: "ASC", sortBy: "name" }),
      ticketTypesRepository.list({ page: 1, pageSize: 500, sortDir: "ASC", sortBy: "name" }),
      prioritiesRepository.list({ page: 1, pageSize: 500, sortDir: "ASC", sortBy: "level" }),
      severitiesRepository.list({ page: 1, pageSize: 500, sortDir: "ASC", sortBy: "level" }),
      categoriesRepository.list({ page: 1, pageSize: 500, sortDir: "ASC", sortBy: "name" }),
      // Round-3 gap-fix — a customer filtering their own ticket list by
      // Status (PRD §24.4) needs the same active-status list the vendor
      // Queue's own dropdown already gets; moved here (from
      // support-tickets.service.ts's own formOptions) so both callers share
      // one implementation instead of two separate queries.
      statusesRepository.list({ page: 1, pageSize: 500, sortDir: "ASC", sortBy: "name" }),
    ]);

    return {
      applications: applications.items.filter((a) => a.status === "active").map((a) => ({ id: a.id, name: a.name, code: a.code })),
      ticketTypes: ticketTypes.items.filter((t) => t.status === "active").map((t) => ({ id: t.id, name: t.name })),
      priorities: priorities.items
        .filter((p) => p.status === "active")
        .map((p) => ({ id: p.id, code: p.code, name: p.name, level: p.level })),
      severities: severities.items
        .filter((s) => s.status === "active")
        .map((s) => ({ id: s.id, code: s.code, name: s.name, level: s.level })),
      categories: categories.items
        .filter((c) => c.status === "active")
        .map((c) => ({ id: c.id, name: c.name, applicationId: c.application?.id ?? null })),
      statuses: statuses.items
        .filter((s) => s.status === "active")
        .map((s) => ({ id: s.id, code: s.code, name: s.name, isInitial: s.isInitial, isResolved: s.isResolved, isClosed: s.isClosed })),
    };
  },

  async getModulesForApplication(applicationId: string): Promise<{ id: string; name: string }[]> {
    const application = await applicationsRepository.findById(applicationId);
    if (!application) throw AppError.notFound("APPLICATION_NOT_FOUND", "Application not found");
    const { items } = await applicationModulesRepository.list(applicationId, { page: 1, pageSize: 500, sortDir: "ASC", sortBy: "name" });
    return items.filter((m) => m.status === "active").map((m) => ({ id: m.id, name: m.name }));
  },

  // ------------------------------------------------------------------
  // Sprint 6 — Ticket Processing (PRD §18-§22/§25.3)
  // ------------------------------------------------------------------

  /** PRD §25.3 "Edit" — descriptive-field-only edit; see UpdateTicketFieldsInput's doc comment for why priority/severity/status/assignment are excluded. */
  async updateTicketFields(ds: DataSource, customer: Customer, ticketId: string, input: UpdateTicketFieldsInput, actor: TicketActor, meta: RequestMeta): Promise<TicketDto> {
    const ticket = await ticketsRepository.findById(ds, ticketId);
    if (!ticket) throw AppError.notFound("TICKET_NOT_FOUND", "Ticket not found");
    await assertNotClosed(ticket);

    if (input.ticketTypeId) {
      const ticketType = await ticketTypesRepository.findById(input.ticketTypeId);
      if (!ticketType || ticketType.status !== "active") throw AppError.badRequest("INVALID_TICKET_TYPE", "Selected ticket type is not valid");
      ticket.ticketTypeId = ticketType.id;
    }
    if (input.categoryId !== undefined) {
      if (input.categoryId) {
        const category = await categoriesRepository.findById(input.categoryId);
        if (!category || category.status !== "active") throw AppError.badRequest("INVALID_CATEGORY", "Selected category is not valid");
        ticket.categoryId = category.id;
      } else {
        ticket.categoryId = null;
      }
    }
    // `undefined` = moduleId untouched by this call; tracked separately from
    // `ticket.moduleId` itself so the master-index sync below (Round-2
    // gap-fix, see the comment near `indexPatch`) knows whether to include
    // it at all, not just what value it ended up with.
    let moduleNameForIndex: string | null | undefined;
    if (input.moduleId !== undefined) {
      if (input.moduleId) {
        const module = await applicationModulesRepository.findById(ticket.applicationId, input.moduleId);
        if (!module || module.status !== "active") throw AppError.badRequest("INVALID_MODULE", "Selected module does not belong to this ticket's application");
        ticket.moduleId = module.id;
        moduleNameForIndex = module.name;
      } else {
        ticket.moduleId = null;
        moduleNameForIndex = null;
      }
    }
    if (input.summary !== undefined) ticket.summary = input.summary;
    if (input.description !== undefined) ticket.description = input.description;
    if (input.expectedResult !== undefined) ticket.expectedResult = input.expectedResult;
    if (input.actualResult !== undefined) ticket.actualResult = input.actualResult;
    if (input.stepsToReproduce !== undefined) ticket.stepsToReproduce = input.stepsToReproduce;
    if (input.applicationVersion !== undefined) ticket.applicationVersion = input.applicationVersion;
    if (input.environment !== undefined) ticket.environment = input.environment;
    if (input.browser !== undefined) ticket.browser = input.browser;
    if (input.operatingSystem !== undefined) ticket.operatingSystem = input.operatingSystem;
    if (input.device !== undefined) ticket.device = input.device;
    if (input.businessImpact !== undefined) ticket.businessImpact = input.businessImpact;
    if (input.usersAffected !== undefined) ticket.usersAffected = input.usersAffected;
    if (input.customerReference !== undefined) ticket.customerReference = input.customerReference;
    if (input.tags !== undefined) ticket.tags = input.tags;
    if (input.apiReference !== undefined) ticket.apiReference = input.apiReference;
    if (input.databaseReference !== undefined) ticket.databaseReference = input.databaseReference;
    if (input.errorMessage !== undefined) ticket.errorMessage = input.errorMessage;
    if (input.logReference !== undefined) ticket.logReference = input.logReference;
    if (input.businessProcess !== undefined) ticket.businessProcess = input.businessProcess;
    if (input.desiredResolutionDate !== undefined) ticket.desiredResolutionDate = input.desiredResolutionDate;

    // Changing impact or urgency re-applies the matrix; no new SLA cycle (§10B).
    let newPriority: Awaited<ReturnType<typeof priorityMatrixService.priorityFor>> = null;
    if (input.impact !== undefined || input.urgency !== undefined) {
      const impact = input.impact !== undefined ? input.impact : ticket.impact;
      const urgency = input.urgency !== undefined ? input.urgency : ticket.urgency;
      const changed = impact !== ticket.impact || urgency !== ticket.urgency;
      ticket.impact = impact ?? null;
      ticket.urgency = urgency ?? null;
      const priority = changed ? await priorityMatrixService.priorityFor(customer.id, impact, urgency) : null;
      if (priority && priority.id !== ticket.priorityId) {
        newPriority = priority;
        ticket.priorityId = priority.id;
        ticket.priorityOverrideReason = null;
      }
    }
    const custom = input.customFields
      ? await formsService.validate(
          "UPDATE",
          { customerId: customer.id, applicationId: ticket.applicationId, ticketTypeId: ticket.ticketTypeId, categoryId: ticket.categoryId },
          input.customFields,
          { ...ticketFacts(ticket), userRole: actor.type },
          await loadValues(ds, ticket.id),
          false,
        )
      : null;

    const saved = await ds.transaction(async (manager) => {
      const t = await ticketsRepository.save(manager, ticket);
      if (custom) await storeValues(manager, t.id, custom.values, custom.versionId);
      await publish(manager, customer.id, "TICKET_UPDATED", t.id, { actorId: actor.id });
      if (newPriority) await publish(manager, customer.id, "PRIORITY_CHANGED", t.id, { priorityId: newPriority.id });
      await recordChange(manager, t, "updated", `Ticket ${t.ticketNumber} details updated`, actor, "TICKET_UPDATED", null, null, meta);
      return t;
    });

    await notificationService.onTicketUpdated(ds, customer, saved);

    // Round-2 gap-fix (Tier 4 #10, plus a pre-existing gap found alongside
    // it): summary/module edits here were never mirrored into the
    // master-store index at all — unlike assign/status/priority/severity
    // below, which already `patch()` it — so the cross-customer Ticket
    // Queue and search would silently go stale on a summary or module
    // rename. Fixed in the same change as wiring up `descriptionExcerpt`,
    // since all three are "this method changed a field the index also
    // carries." Best-effort, same as every other `patch()` call site.
    const indexPatch: Partial<{ categoryId: string | null; ticketTypeId: string; ticketTypeName: string; summary: string; moduleId: string | null; moduleName: string | null; descriptionExcerpt: string }> = {};
    if (input.summary !== undefined) indexPatch.summary = saved.summary;
    if (input.categoryId !== undefined) indexPatch.categoryId = saved.categoryId ?? null;
    if (input.ticketTypeId) {
      indexPatch.ticketTypeId = saved.ticketTypeId;
      indexPatch.ticketTypeName = (await ticketTypesRepository.findById(saved.ticketTypeId))?.name ?? "Unknown";
    }
    if (moduleNameForIndex !== undefined) {
      indexPatch.moduleId = saved.moduleId;
      indexPatch.moduleName = moduleNameForIndex;
    }
    if (input.description !== undefined) indexPatch.descriptionExcerpt = excerptDescription(saved.description);
    if (Object.keys(indexPatch).length > 0) {
      await supportTicketIndexService.patch(saved.id, indexPatch);
    }
    if (newPriority) await supportTicketIndexService.patch(saved.id, { priorityId: newPriority.id, priorityCode: newPriority.code });
    await runTicketHooks(ds, customer, saved.id, "TICKET_UPDATED");
    await dispatchOutbox(ds, customer);

    const refs = await batchResolveReferences(referenceIdsFor([saved]), assigneeIdsFor([saved]));
    return composeFullDto(ds, saved, refs, { includeInternal: true });
  },

  /** PRD §19/§25.3 Assign/Reassign — `assigneeId: null` unassigns. Which exact permission is required depends on the ticket's CURRENT state (unassigned -> TICKET_ASSIGN, already assigned -> TICKET_REASSIGN), so the route only narrows to "one of the two" and this method makes the exact call. */
  async assignTicket(ds: DataSource, customer: Customer, ticketId: string, assigneeId: string | null, actor: TicketActor, actorPermissions: Set<string>, meta: RequestMeta): Promise<TicketDto> {
    const ticket = await ticketsRepository.findById(ds, ticketId);
    if (!ticket) throw AppError.notFound("TICKET_NOT_FOUND", "Ticket not found");
    await assertNotClosed(ticket);

    requireOneOf(actorPermissions, [ticket.assignedTo ? PERMISSIONS.TICKET_REASSIGN : PERMISSIONS.TICKET_ASSIGN]);

    const previousAssigneeId = ticket.assignedTo ?? null;
    if (previousAssigneeId === (assigneeId ?? null)) {
      throw AppError.badRequest("ASSIGNEE_UNCHANGED", "Ticket is already assigned to that user");
    }
    const previousAssignee = previousAssigneeId ? await resolveAssignableUser(previousAssigneeId).catch(() => null) : null;
    const newAssignee = assigneeId ? await resolveAssignableUser(assigneeId) : null;

    ticket.assignedTo = newAssignee ? newAssignee.id : null;

    const eventType = previousAssigneeId ? "reassigned" : "assigned";
    const description = newAssignee
      ? `${previousAssigneeId ? "Reassigned" : "Assigned"} to ${newAssignee.firstName} ${newAssignee.lastName}`
      : "Unassigned";
    const previousName = previousAssignee ? `${previousAssignee.firstName} ${previousAssignee.lastName}` : null;
    const newName = newAssignee ? `${newAssignee.firstName} ${newAssignee.lastName}` : null;

    let saved = await ds.transaction(async (manager) => {
      const t = await ticketsRepository.save(manager, ticket);
      await recordChange(manager, t, eventType, description, actor, previousAssigneeId ? "TICKET_REASSIGNED" : "TICKET_ASSIGNED", previousName, newName, meta);
      await publish(manager, customer.id, "ASSIGNMENT_CHANGED", t.id, { assigneeId: newAssignee?.id ?? null });
      return t;
    });

    await supportTicketIndexService.patch(ticket.id, { assigneeId: newAssignee?.id ?? null, assigneeName: newName });

    // PRD US-032 (Sprint 8) — only a real assignment notifies; unassigning has no PRD event and no one to notify.
    if (newAssignee) {
      await notificationService.onTicketAssigned(ds, customer, saved, newAssignee, Boolean(previousAssigneeId));
    }
    // PRD Phase 3 §9.5 — a first assignment moves New/Open/Reopened to Assigned.
    if (newAssignee && !previousAssigneeId) {
      await ticketsService.moveToAssigned(ds, customer, saved.id, meta);
      saved = (await ticketsRepository.findById(ds, saved.id))!;
    }
    await dispatchOutbox(ds, customer);

    const refs = await batchResolveReferences(referenceIdsFor([saved]), assigneeIdsFor([saved]));
    return composeFullDto(ds, saved, refs, { includeInternal: true });
  },

  /** A history and audit entry for something that happened around a ticket (approval, routing, link). Hidden from customers. */
  async recordEvent(ds: DataSource, ticketId: string, kind: "approval" | "routing" | "link", description: string, actor: TicketActor, action: string): Promise<void> {
    const ticket = await ticketsRepository.findById(ds, ticketId);
    if (ticket) await recordChange(ds, ticket, `internal_${kind}`, description.slice(0, 255), actor, action, null, description.slice(0, 255), {});
  },

  /**
   * Applies a routing rule's outcome: group, optional engineer, history and
   * index. SLA timers are deliberately untouched (§11.5). Returns false when
   * nothing changed.
   */
  async applyRouting(
    ds: DataSource,
    customer: Customer,
    ticketId: string,
    target: { group: SupportGroup | null; assignee: User | null; reason: string; notify: boolean },
  ): Promise<boolean> {
    const ticket = await ticketsRepository.findById(ds, ticketId);
    if (!ticket) return false;
    const groupId = target.group?.id ?? ticket.supportGroupId ?? null;
    const assigneeId = target.assignee?.id ?? null;
    if (groupId === (ticket.supportGroupId ?? null) && assigneeId === (ticket.assignedTo ?? null)) return false;

    const firstAssignment = !ticket.assignedTo && Boolean(assigneeId);
    ticket.supportGroupId = groupId;
    if (target.group) ticket.supportLevelId = target.group.supportLevel.id;
    ticket.assignedTo = assigneeId;
    const who = target.assignee ? `${target.assignee.firstName} ${target.assignee.lastName}` : "the queue";
    await ds.transaction(async (manager) => {
      const t = await ticketsRepository.save(manager, ticket);
      const group = target.group ? ` (${target.group.name})` : "";
      await recordChange(manager, t, "internal_routing", `Routed to ${who}${group}: ${target.reason}`.slice(0, 255), SYSTEM_ACTOR, "TICKET_ROUTED", null, who, {});
      await publish(manager, customer.id, "ASSIGNMENT_CHANGED", t.id, { assigneeId, supportGroupId: groupId });
    });
    await supportTicketIndexService.patch(ticket.id, { assigneeId, assigneeName: target.assignee ? who : null });
    if (target.notify && target.assignee) await notificationService.onTicketAssigned(ds, customer, ticket, target.assignee, false);
    else if (target.notify && target.group) {
      const members = await supportGroupsRepository.listMembers(target.group.id);
      await notificationService.notifyUsers(
        ds,
        customer,
        ticket,
        "WORKFLOW_NOTICE",
        { vendorUserIds: members.map((m) => m.user.id) },
        `${ticket.ticketNumber} routed to ${target.group.name}`,
        `Ticket ${ticket.ticketNumber} is waiting in the ${target.group.name} queue.`,
        { noticeTitle: "a ticket in your queue", noticeMessage: `It is waiting in the ${target.group.name} queue.` },
      );
    }
    if (firstAssignment) await ticketsService.moveToAssigned(ds, customer, ticket.id, {});
    return true;
  },

  /** Performs whichever automatic steps the workflow publishes towards Assigned; does nothing otherwise. */
  async moveToAssigned(ds: DataSource, customer: Customer, ticketId: string, meta: RequestMeta): Promise<void> {
    for (const [from, to] of [["NEW", "OPEN"], ["OPEN", "ASSIGNED"], ["REOPENED", "ASSIGNED"]]) {
      const ticket = await ticketsRepository.findById(ds, ticketId);
      if (!ticket) return;
      if ((await resolveStatusById(ticket.statusId)).code !== from) continue;
      const target = await AppDataSource.getRepository(Status).findOne({ where: { code: to, status: "active" } });
      if (!target) return;
      try {
        await ticketsService.changeStatus(ds, customer, ticketId, target.id, SYSTEM_ACTOR, new Set(), meta, {}, { source: "ASSIGNMENT" });
      } catch (err) {
        logger.info("Assignment did not change the status", { ticketId, to, reason: err instanceof Error ? err.message : err });
        return;
      }
    }
  },

  /**
   * PRD §14/§18/§25.3 "Change Status", plus the Resolve/Close/Reopen quick
   * actions — all one endpoint, because they are all "set `statusId` to
   * something else": which exact permission a given transition needs is
   * derived from the target (and current) status's `isResolved`/`isClosed`
   * flags (development plan §4: never hardcode a status name), not from
   * which UI button the frontend happened to render.
   */
  async changeStatus(
    ds: DataSource,
    customer: Customer,
    ticketId: string,
    statusId: string,
    actor: TicketActor,
    actorPermissions: Set<string>,
    meta: RequestMeta,
    details: StatusChangeDetails = {},
    options: TransitionOptions = {},
  ): Promise<TicketDto> {
    const ticket = await ticketsRepository.findById(ds, ticketId);
    if (!ticket) throw AppError.notFound("TICKET_NOT_FOUND", "Ticket not found");

    if (options.expectedVersion !== undefined && options.expectedVersion !== ticket.version) {
      throw AppError.conflict("TICKET_VERSION_CONFLICT", "This ticket changed since you opened it. Refresh and try again.");
    }
    const loadedVersion = ticket.version;
    const source: TriggerSource = options.override ? "OVERRIDE" : options.source ?? (actor.type === "tenant_user" ? "CUSTOMER" : "USER");
    const isSystem = SYSTEM_SOURCES.includes(source);

    const [currentStatus, targetStatus] = await Promise.all([resolveStatusById(ticket.statusId), resolveStatusById(statusId)]);
    if (currentStatus.id === targetStatus.id) throw AppError.badRequest("STATUS_UNCHANGED", "Ticket is already in the selected status");

    let requiredPermission: PermissionCode;
    let eventType: "closed" | "resolved" | "reopened" | "status_changed";
    let auditAction: string;
    if (targetStatus.isClosed && !currentStatus.isClosed) {
      requiredPermission = PERMISSIONS.TICKET_CLOSE;
      eventType = "closed";
      auditAction = "TICKET_CLOSED";
    } else if (targetStatus.isResolved && !currentStatus.isResolved && !targetStatus.isClosed) {
      requiredPermission = PERMISSIONS.TICKET_RESOLVE;
      eventType = "resolved";
      auditAction = "TICKET_RESOLVED";
    } else if ((currentStatus.isResolved || currentStatus.isClosed) && !targetStatus.isResolved && !targetStatus.isClosed) {
      requiredPermission = PERMISSIONS.TICKET_REOPEN;
      eventType = "reopened";
      auditAction = "TICKET_REOPENED";
    } else {
      requiredPermission = PERMISSIONS.TICKET_UPDATE;
      eventType = "status_changed";
      auditAction = "TICKET_STATUS_CHANGED";
    }
    // System transitions carry no user permission (§9.1); everyone else needs it, override included.
    if (!isSystem) requireOneOf(actorPermissions, [requiredPermission]);

    // Checked after the permission, so a caller without the right to make
    // this kind of change learns nothing about the workflow.
    const instance = await ensureInstance(ds, customer.id, ticket);
    const definition = await loadDefinition(instance.workflowVersionId);
    const transition = findTransition(definition, currentStatus.id, targetStatus.id);
    const history = {
      instance,
      transitionId: transition?.id ?? null,
      fromStatusId: currentStatus.id,
      toStatusId: targetStatus.id,
      actorId: actor.id,
      actorName: actor.name,
      source,
    };
    const reject = async (error: AppError) => {
      await writeHistory(ds, { ...history, result: "REJECTED", detail: error.message });
      return error;
    };

    await publish(ds, customer.id, "STATUS_TRANSITION_REQUESTED", ticket.id, { fromStatusId: currentStatus.id, toStatusId: targetStatus.id, source });
    if (options.override) {
      if (!definition.version.allowOverride) throw await reject(AppError.forbidden("OVERRIDE_NOT_ALLOWED", "This workflow does not permit an override"));
    } else {
      if (!transition) {
        throw await reject(AppError.badRequest("INVALID_STATUS_TRANSITION", `A ticket cannot move from ${currentStatus.name} to ${targetStatus.name}`));
      }
      const blocked = await actorBlockReason(transition, isSystem ? { kind: "system" } : actor.type === "tenant_user" ? { kind: "customer" } : { kind: "vendor", id: actor.id });
      if (blocked) throw await reject(AppError.forbidden("TRANSITION_NOT_ALLOWED", blocked));
    }
    // PRD §67/§68 — what each kind of transition must record.
    const isResolving = targetStatus.isResolved && !currentStatus.isResolved;
    if (isResolving && !details.resolutionSummary) {
      throw AppError.badRequest("RESOLUTION_SUMMARY_REQUIRED", "A resolution summary is required to resolve a ticket");
    }
    if (targetStatus.isClosed && !targetStatus.isResolved && !details.closureReason) {
      throw AppError.badRequest("CLOSURE_REASON_REQUIRED", `A closure reason is required to mark a ticket ${targetStatus.name}`);
    }
    if (eventType === "reopened" && !details.reopenReason) {
      throw AppError.badRequest("REOPEN_REASON_REQUIRED", "A reason is required to reopen a ticket");
    }

    // Sprint 22 (SLA Lifecycle) — captured before `ticket.resolvedAt` is
    // overwritten just below, so `resolutionNowComplete` can tell "this
    // status change is what first resolved the ticket" apart from "the
    // ticket was already resolved and is just moving between two
    // resolved-ish statuses (e.g. Resolved -> Closed)." Only the former
    // should ever fire `slaLifecycleService.completeResolution()`.
    const previousResolvedAt = ticket.resolvedAt ?? null;

    ticket.statusId = targetStatus.id;
    // Closing an already-resolved ticket keeps the moment it was resolved.
    ticket.resolvedAt = targetStatus.isResolved || targetStatus.isClosed ? previousResolvedAt ?? new Date() : null;
    ticket.closedAt = targetStatus.isClosed ? new Date() : null;

    const resolutionNowComplete = !previousResolvedAt && Boolean(ticket.resolvedAt);

    // §68.6: reopening never clears the resolution text or who resolved it;
    // the next resolution replaces them, and each one stays in the history.
    if (isResolving) {
      ticket.resolutionSummary = details.resolutionSummary;
      ticket.rootCause = details.rootCause ?? null;
      ticket.correctiveAction = details.correctiveAction ?? null;
      ticket.workaround = details.workaround ?? null;
      ticket.resolutionVersion = details.resolutionVersion ?? null;
      ticket.resolvedBy = actor.id;
      ticket.customerVerification = "PENDING";
    }
    if (targetStatus.isClosed) {
      ticket.closedBy = actor.id;
      ticket.closureReason = details.closureReason ?? null;
    } else {
      ticket.closedBy = null;
      ticket.closureReason = null;
    }
    if (actor.type === "tenant_user") {
      if (eventType === "reopened") ticket.customerVerification = "REJECTED";
      else if (targetStatus.isClosed) ticket.customerVerification = "CONFIRMED";
    }
    if (eventType === "reopened") {
      ticket.reopenReason = details.reopenReason;
      ticket.reopenedAt = new Date();
    }

    if (transition && !options.override) {
      const blocked = await guardBlockReason(transition, ticket, { ...details }, await loadValues(ds, ticket.id));
      if (blocked) throw await reject(AppError.badRequest("TRANSITION_GUARD_FAILED", blocked));
    }
    // Approvals can never be skipped, by override included (§19).
    const gate = await transitionGateReason({ ds, customer, ticket, definition, transition, fromStatusId: currentStatus.id, targetStatusId: targetStatus.id, override: Boolean(options.override) });
    if (gate) throw await reject(AppError.badRequest("APPROVAL_REQUIRED", gate));

    // A published closure or transition form applies to this change too (§14.1).
    const formContext = targetStatus.isClosed ? "CLOSURE" : "TRANSITION";
    const formScope = { customerId: customer.id, applicationId: ticket.applicationId, ticketTypeId: ticket.ticketTypeId, categoryId: ticket.categoryId };
    const custom =
      !isSystem && actor.type === "vendor_user"
        ? await formsService.validate(formContext, formScope, details.customFields ?? {}, { ...ticketFacts(ticket), userRole: actor.type }, await loadValues(ds, ticket.id), false)
        : null;

    const reason = options.override ? `Override: ${options.override.reason}` : eventType === "reopened" ? details.reopenReason : targetStatus.isClosed ? details.closureReason : undefined;
    const historyReason = reason ?? details.comment;
    // `ticket_history.description` is a varchar(255) column.
    const description = `Status changed from ${currentStatus.name} to ${targetStatus.name}${reason ? `: ${reason}` : ""}`.slice(0, 255);

    const state = definition.states.find((s) => s.statusId === targetStatus.id);
    const saved = await ds.transaction(async (manager) => {
      await assertTicketVersion(manager, ticket.id, loadedVersion);
      const t = await ticketsRepository.save(manager, ticket);
      if (custom) await storeValues(manager, t.id, custom.values, custom.versionId);
      await recordChange(manager, t, eventType, description, actor, options.override ? "WORKFLOW_OVERRIDDEN" : auditAction, currentStatus.name, targetStatus.name, meta);
      const finished = Boolean(state?.isTerminal);
      await manager.getRepository(WorkflowInstance).update(instance.id, {
        currentStateId: state?.id ?? null,
        instanceStatus: finished ? "COMPLETED" : "ACTIVE",
        completedAt: finished ? new Date() : null,
        lastTransitionAt: new Date(),
      });
      await writeHistory(manager, { ...history, reason: historyReason });
      const data = { fromStatusId: currentStatus.id, toStatusId: targetStatus.id, toStatusCode: targetStatus.code, source };
      await publish(manager, customer.id, "STATUS_CHANGED", t.id, data);
      if (eventType !== "status_changed") await publish(manager, customer.id, `TICKET_${eventType.toUpperCase()}`, t.id, data);
      return t;
    });

    await supportTicketIndexService.patch(ticket.id, { statusId: targetStatus.id, statusCode: targetStatus.code });

    // PRD US-033 + §27 (Sprint 8).
    await notificationService.onTicketStatusChanged(ds, customer, saved, eventType, targetStatus.name);

    // Sprint 22 (SLA Lifecycle, development plan §1.3/§3) — every SLA
    // side-effect of a status change, run *after* the status change itself
    // has already committed and notified, each isolated in its own
    // try/catch so a lifecycle failure never turns a successful status
    // change into an error response (same discipline as every other
    // best-effort side-effect in this file). Reopen gets its own,
    // mutually-exclusive branch (a fresh SLA cycle, not a pause/resume/
    // completion on the just-superseded one) — see
    // `slaLifecycleService.reopenCycle()`'s own doc comment for why.
    if (eventType === "reopened") {
      try {
        await slaLifecycleService.reopenCycle(ds, customer, saved);
      } catch (err) {
        logger.error("SLA reopen-cycle handling failed", { ticketId: saved.id, error: err instanceof Error ? err.message : err });
      }
    } else {
      // A workflow state may override the status's pause flags (PRD Phase 3 §15).
      const before = pauseFlags(definition, currentStatus);
      const after = pauseFlags(definition, targetStatus);
      const pausing = { response: after.response && !before.response, resolution: after.resolution && !before.resolution };
      const resuming = { response: !after.response && before.response, resolution: !after.resolution && before.resolution };
      if (resuming.response || resuming.resolution) {
        try {
          await slaLifecycleService.resume(ds, saved, new Date(), resuming);
        } catch (err) {
          logger.error("SLA resume failed", { ticketId: saved.id, error: err instanceof Error ? err.message : err });
        }
      }
      if (pausing.response || pausing.resolution) {
        try {
          await slaLifecycleService.pause(ds, saved, `Status: ${targetStatus.name}`, new Date(), pausing);
        } catch (err) {
          logger.error("SLA pause failed", { ticketId: saved.id, error: err instanceof Error ? err.message : err });
        }
      }

      if (resolutionNowComplete) {
        try {
          await slaLifecycleService.completeResolution(ds, saved, ticket.resolvedAt ?? new Date());
        } catch (err) {
          logger.error("SLA resolution-completion failed", { ticketId: saved.id, error: err instanceof Error ? err.message : err });
        }
      }
    }

    await autoCloseService.onStatusChanged(ds, customer, saved, currentStatus, targetStatus);
    await runTicketHooks(ds, customer, saved.id, "STATUS_CHANGED", { fromStatusId: currentStatus.id, toStatusId: targetStatus.id });
    await dispatchOutbox(ds, customer);

    const refs = await batchResolveReferences(referenceIdsFor([saved]), assigneeIdsFor([saved]));
    return composeFullDto(ds, saved, refs, { includeInternal: true });
  },

  /**
   * PRD gap-fix (§5/§6 "Reopen eligible tickets" for Customer
   * Administrator/Customer User, US-020, acceptance criterion §57.15) —
   * before this, only the vendor support side could ever change a
   * ticket's status; a customer had no way to reopen a ticket they
   * believed wasn't actually fixed. Deliberately narrow rather than
   * exposing the general `changeStatus` endpoint to the customer portal:
   * the only allowed target is the one fixed "REOPENED" status (never a
   * customer-chosen status), and only when the ticket is currently
   * resolved or closed ("eligible" per the PRD's own wording) — reusing
   * `changeStatus` itself for the actual mutation means the notification,
   * audit/history, and support-index-sync behavior stay in exactly one
   * place rather than a second, drifting copy of that logic. `TenantUser`
   * has no permission table of its own (see TenantUser.ts's Sprint 5
   * note — both tenant roles have identical ticket capabilities), so the
   * `actorPermissions` set `changeStatus` expects is synthesized here with
   * exactly the one permission this action needs, rather than reworking
   * that method's signature just for its one non-RBAC caller.
   */
  async reopenAsCustomer(ds: DataSource, customer: Customer, ticketId: string, reason: string, actor: TicketActor, meta: RequestMeta): Promise<TicketDto> {
    const ticket = await ticketsRepository.findById(ds, ticketId);
    if (!ticket) throw AppError.notFound("TICKET_NOT_FOUND", "Ticket not found");

    const currentStatus = await resolveStatusById(ticket.statusId);
    if (!currentStatus.isResolved && !currentStatus.isClosed) {
      throw AppError.badRequest("TICKET_NOT_ELIGIBLE_FOR_REOPEN", "Only a resolved or closed ticket can be reopened");
    }

    const reopenedStatus = await resolveStatusByCode("REOPENED");
    return ticketsService.changeStatus(ds, customer, ticketId, reopenedStatus.id, actor, new Set([PERMISSIONS.TICKET_REOPEN]), meta, { reopenReason: reason });
  },

  /**
   * Round-2 gap-fix (Tier 1 #1, PRD §5/§6/§25.3 "Close/Confirm Resolution")
   * — the mirror image of `reopenAsCustomer` right above: before this, a
   * customer could reopen a ticket they weren't satisfied with, but had no
   * way to confirm they *were* satisfied and close it themselves — every
   * ticket sat as "Resolved" until a vendor support agent closed it, which
   * left the customer's own confirmation step (implied by "confirm
   * resolution") entirely unimplemented. Same narrow-reuse pattern as
   * `reopenAsCustomer`: only allowed when the ticket is currently
   * "Resolved" (not already closed, not still open), and the only target
   * is the one fixed "CLOSED" status — never a customer-chosen one.
   */
  async confirmResolutionAsCustomer(ds: DataSource, customer: Customer, ticketId: string, actor: TicketActor, meta: RequestMeta): Promise<TicketDto> {
    const ticket = await ticketsRepository.findById(ds, ticketId);
    if (!ticket) throw AppError.notFound("TICKET_NOT_FOUND", "Ticket not found");

    const currentStatus = await resolveStatusById(ticket.statusId);
    if (!currentStatus.isResolved || currentStatus.isClosed) {
      throw AppError.badRequest("TICKET_NOT_ELIGIBLE_FOR_CLOSE", "Only a resolved ticket can be confirmed and closed");
    }

    const closedStatus = await resolveStatusByCode("CLOSED");
    return ticketsService.changeStatus(ds, customer, ticketId, closedStatus.id, actor, new Set([PERMISSIONS.TICKET_CLOSE]), meta, { closureReason: "Resolution confirmed by customer" });
  },

  /** PRD §25.3 "Change Priority". */
  async changePriority(ds: DataSource, customer: Customer, ticketId: string, priorityId: string, actor: TicketActor, meta: RequestMeta, reason?: string): Promise<TicketDto> {
    const ticket = await ticketsRepository.findById(ds, ticketId);
    if (!ticket) throw AppError.notFound("TICKET_NOT_FOUND", "Ticket not found");
    await assertNotClosed(ticket);

    const [currentPriority, targetPriority] = await Promise.all([resolvePriorityById(ticket.priorityId), resolvePriorityById(priorityId)]);
    if (currentPriority.id === targetPriority.id) throw AppError.badRequest("PRIORITY_UNCHANGED", "Ticket already has the selected priority");

    // With the matrix on, a manual change is an override: it needs the permission and a reason.
    const matrixPriority = await priorityMatrixService.priorityFor(customer.id, ticket.impact, ticket.urgency);
    if (matrixPriority && matrixPriority.id !== targetPriority.id && actor.id !== SYSTEM_ACTOR.id) {
      if (!actor.permissions?.has(PERMISSIONS.PRIORITY_OVERRIDE)) throw AppError.forbidden("FORBIDDEN", `Missing required permission(s): ${PERMISSIONS.PRIORITY_OVERRIDE}`);
      if (!reason) throw AppError.badRequest("OVERRIDE_REASON_REQUIRED", "Give a reason for overriding the priority matrix");
    }
    ticket.priorityId = targetPriority.id;
    ticket.priorityOverrideReason = matrixPriority && matrixPriority.id !== targetPriority.id ? (reason ?? null) : null;
    const description = `Priority changed from ${currentPriority.name} to ${targetPriority.name}`;

    const saved = await ds.transaction(async (manager) => {
      const t = await ticketsRepository.save(manager, ticket);
      await recordChange(manager, t, "priority_changed", description, actor, "TICKET_PRIORITY_CHANGED", currentPriority.name, targetPriority.name, meta);
      await publish(manager, customer.id, "PRIORITY_CHANGED", t.id, { priorityId: targetPriority.id });
      return t;
    });

    await supportTicketIndexService.patch(ticket.id, { priorityId: targetPriority.id, priorityCode: targetPriority.code });
    await dispatchOutbox(ds, customer);

    const refs = await batchResolveReferences(referenceIdsFor([saved]), assigneeIdsFor([saved]));
    return composeFullDto(ds, saved, refs, { includeInternal: true });
  },

  /** PRD §25.3 "Change Severity". */
  async changeSeverity(ds: DataSource, customer: Customer, ticketId: string, severityId: string, actor: TicketActor, meta: RequestMeta): Promise<TicketDto> {
    const ticket = await ticketsRepository.findById(ds, ticketId);
    if (!ticket) throw AppError.notFound("TICKET_NOT_FOUND", "Ticket not found");
    await assertNotClosed(ticket);

    const [currentSeverity, targetSeverity] = await Promise.all([resolveSeverityById(ticket.severityId), resolveSeverityById(severityId)]);
    if (currentSeverity.id === targetSeverity.id) throw AppError.badRequest("SEVERITY_UNCHANGED", "Ticket already has the selected severity");

    ticket.severityId = targetSeverity.id;
    const description = `Severity changed from ${currentSeverity.name} to ${targetSeverity.name}`;

    const saved = await ds.transaction(async (manager) => {
      const t = await ticketsRepository.save(manager, ticket);
      await recordChange(manager, t, "severity_changed", description, actor, "TICKET_SEVERITY_CHANGED", currentSeverity.name, targetSeverity.name, meta);
      await publish(manager, customer.id, "SEVERITY_CHANGED", t.id, { severityId: targetSeverity.id });
      return t;
    });

    await supportTicketIndexService.patch(ticket.id, { severityId: targetSeverity.id, severityCode: targetSeverity.code });
    await dispatchOutbox(ds, customer);

    const refs = await batchResolveReferences(referenceIdsFor([saved]), assigneeIdsFor([saved]));
    return composeFullDto(ds, saved, refs, { includeInternal: true });
  },

  /**
   * Sprint 24 (L1/L2/L3) — the "manual escalation dialog" the development
   * plan's Sprint 24 line calls for: a support user explicitly routes a
   * ticket to a different support group (and, since a group belongs to
   * exactly one tier, that group's own level). Sprint 25 (Automatic
   * Escalation) is the second intended writer of this same schema, exactly
   * as this method's own Sprint 24 doc comment predicted — `origin` is the
   * only change needed: `escalationEvaluator.ts` calls `autoEscalateTicket`
   * below, which supplies a non-`"MANUAL"` `triggerType`/`escalationRuleId`
   * and a system actor instead of a route handler's real caller.
   *
   * No "already at this level" / "max level" guard for a *manual*
   * escalation — that stays this permissive on purpose, same spirit as
   * `changePriority` allowing a priority decrease; max-level enforcement
   * (development plan §2 Sprint 25) only ever gates the automatic path,
   * in `autoEscalateTicket` below.
   *
   * Sprint 25 also adds `customer` (absent from this method's original
   * Sprint 24 signature, since nothing notified on escalation yet) so this
   * one method — the shared writer for both manual and automatic
   * escalation — can be the single place that notifies the *target* support
   * group's members, same "one shared method, one notification call site"
   * shape `assignTicket`/`changeStatus` already use, rather than
   * duplicating the notify step in the controller and in
   * `escalationEvaluator.ts`.
   */
  async escalateTicket(
    ds: DataSource,
    customer: Customer,
    ticketId: string,
    targetSupportGroupId: string,
    notes: string | null,
    actor: TicketActor,
    meta: RequestMeta,
    origin: { triggerType: EscalationTriggerType; escalationRuleId?: string | null } = { triggerType: "MANUAL" },
  ): Promise<TicketDto> {
    const ticket = await ticketsRepository.findById(ds, ticketId);
    if (!ticket) throw AppError.notFound("TICKET_NOT_FOUND", "Ticket not found");
    await assertNotClosed(ticket);

    const targetGroup = await resolveSupportGroupById(targetSupportGroupId);
    if (ticket.supportGroupId === targetGroup.id) {
      throw AppError.badRequest("SUPPORT_GROUP_UNCHANGED", "Ticket is already routed to that support group");
    }

    const previousLevelId = ticket.supportLevelId ?? null;
    const previousGroup = ticket.supportGroupId
      ? await AppDataSource.getRepository(SupportGroup).findOne({ where: { id: ticket.supportGroupId } })
      : null;

    // An automatic escalation hands the ticket to the new group's queue; a person
    // escalating by hand can reassign it themselves.
    const previousAssigneeId = ticket.assignedTo ?? null;
    if (origin.triggerType !== "MANUAL") ticket.assignedTo = null;

    ticket.supportGroupId = targetGroup.id;
    ticket.supportLevelId = targetGroup.supportLevel.id;
    ticket.escalationLevel = (ticket.escalationLevel ?? 0) + 1;

    const isAutomatic = origin.triggerType !== "MANUAL";
    const description = `${isAutomatic ? "Automatically escalated" : "Escalated"} from ${previousGroup?.name ?? "no support group"} to ${targetGroup.name} (${targetGroup.supportLevel.name})`;

    const saved = await ds.transaction(async (manager) => {
      const t = await ticketsRepository.save(manager, ticket);
      await manager.getRepository(TicketEscalation).save(
        manager.getRepository(TicketEscalation).create({
          ticket: t,
          escalationRuleId: origin.escalationRuleId ?? null,
          triggerType: origin.triggerType,
          fromSupportLevelId: previousLevelId,
          fromSupportGroupId: previousGroup?.id ?? null,
          previousAssigneeId,
          escalatedByName: actor.name,
          toSupportGroupId: targetGroup.id,
          status: "PENDING",
          triggeredAt: new Date(),
          notes: notes ?? null,
        }),
      );
      await recordChange(manager, t, "escalated", description, actor, isAutomatic ? "TICKET_AUTO_ESCALATED" : "TICKET_ESCALATED", previousGroup?.name ?? null, targetGroup.name, meta);
      await publish(manager, customer.id, "TICKET_ESCALATED", t.id, { supportGroupId: targetGroup.id });
      return t;
    });

    // Sprint 26 (Dashboards) — no earlier call site in this method already
    // patches `SupportTicketIndex` (escalation doesn't touch the
    // status/priority/severity/assignee fields the other mutation methods
    // sync), so this is its own best-effort sync, same "never blocks the
    // primary mutation" contract as every other `supportTicketIndexService`
    // call in this file.
    await supportTicketIndexService.patch(saved.id, {
      escalationLevel: saved.escalationLevel,
      lastEscalatedAt: new Date(),
      supportLevelId: saved.supportLevelId,
      ...(isAutomatic ? { assigneeId: null, assigneeName: null } : {}),
    });

    // Awaited, not fire-and-forget, same pattern every other
    // `notificationService.on*` call site in this file already follows —
    // notification failure (e.g. SMTP down) must never fail the escalation
    // itself; `notification.service.ts`'s own `sendNotificationEmail`
    // swallows and logs its own errors, so nothing extra is needed here.
    // Recipients are the *target* group's active members, plus whichever
    // raw addresses the firing `EscalationRule.notifyEmails` lists (`null`
    // for a manual escalation, which has no rule behind it at all).
    const members = await supportGroupsRepository.listMembers(targetGroup.id);
    const activeMembers = members
      .filter((m) => m.user.status === "active")
      .map((m) => ({ id: m.user.id, email: m.user.email, firstName: m.user.firstName, lastName: m.user.lastName }));
    const firingRule = origin.escalationRuleId ? await AppDataSource.getRepository(EscalationRule).findOne({ where: { id: origin.escalationRuleId } }) : null;
    const ruleEmails = firingRule?.notifyEmails
      ? firingRule.notifyEmails.split(",").map((e) => e.trim()).filter(Boolean)
      : [];
    await notificationService.onTicketEscalated(ds, customer, saved, targetGroup.name, activeMembers, ESCALATION_TRIGGER_LABELS[origin.triggerType], ruleEmails, notes, origin.triggerType === "MANUAL");

    const refs = await batchResolveReferences(referenceIdsFor([saved]), assigneeIdsFor([saved]));
    return composeFullDto(ds, saved, refs, { includeInternal: true });
  },

  /**
   * Sprint 25 (Automatic Escalation) — the SLA Worker's own writer, wrapping
   * `escalateTicket()` above with the two things a human-driven call
   * (`escalateTicket` from a route handler) doesn't need: max-level
   * enforcement, and treating "the ticket is already routed to this rule's
   * target group" as a silent no-op rather than the `400
   * SUPPORT_GROUP_UNCHANGED` a manual attempt would correctly get — the
   * worker isn't a user who made a mistake, it's re-evaluating on every
   * tick, so "nothing to do" is the expected steady state once a rule has
   * already fired. This "already at target" check doubles as this sprint's
   * whole idempotency story for automatic escalation (documented on
   * `escalationEvaluator.ts`): a rule that already routed a ticket to its
   * target group becomes a silent no-op on every later tick, until the
   * ticket moves off that group again (e.g. a new SLA cycle after reopen).
   * Returns `null` whenever no escalation happened (missing ticket, already
   * routed there, or at the cap), so `escalationEvaluator.ts` knows not to
   * treat it as a fresh escalation.
   */
  async autoEscalateTicket(
    ds: DataSource,
    customer: Customer,
    ticketId: string,
    targetSupportGroupId: string,
    rule: { id: string; name: string; triggerType: EscalationTriggerType },
    meta: RequestMeta,
  ): Promise<TicketDto | null> {
    const ticket = await ticketsRepository.findById(ds, ticketId);
    if (!ticket) return null;
    if (ticket.supportGroupId === targetSupportGroupId) return null;

    if ((ticket.escalationLevel ?? 0) >= env.ESCALATION_MAX_AUTO_LEVEL) {
      logger.warn("Automatic escalation skipped — ticket already at the automatic-escalation cap", {
        ticketId,
        escalationLevel: ticket.escalationLevel,
        cap: env.ESCALATION_MAX_AUTO_LEVEL,
        ruleId: rule.id,
      });
      return null;
    }

    // Only ever move up the levels, so rules pointing at each other cannot bounce a ticket.
    if (ticket.supportLevelId) {
      const [current, target] = await Promise.all([
        AppDataSource.getRepository(SupportLevel).findOne({ where: { id: ticket.supportLevelId } }),
        resolveSupportGroupById(targetSupportGroupId),
      ]);
      if (current && target.supportLevel.level <= current.level) return null;
    }

    return ticketsService.escalateTicket(ds, customer, ticketId, targetSupportGroupId, `Automatically escalated by rule "${rule.name}"`, SYSTEM_ESCALATION_ACTOR, meta, {
      triggerType: rule.triggerType,
      escalationRuleId: rule.id,
    });
  },

  /**
   * Sprint 25 (Automatic Escalation) — the "escalation notifications/
   * history" viewer's one mutation: an engineer acknowledges a `PENDING`
   * escalation on their own ticket, gated on the same `ESCALATION_EXECUTE`
   * permission the manual-escalation route already uses (that permission's
   * own Sprint 19 seed comment already names "acknowledging an escalation
   * landing on their own ticket" as one of its two intended uses — this is
   * the first sprint that actually builds the second one). Idempotent by
   * design: acknowledging an already-`ACKNOWLEDGED`/`RESOLVED` row is a
   * `400`, not a silent no-op, so the UI can't paper over acknowledging
   * twice by two different people.
   */
  async acknowledgeEscalation(ds: DataSource, ticketId: string, escalationId: string, actor: TicketActor, meta: RequestMeta): Promise<TicketDto> {
    const ticket = await ticketsRepository.findById(ds, ticketId);
    if (!ticket) throw AppError.notFound("TICKET_NOT_FOUND", "Ticket not found");

    const escalation = await ticketsRepository.findEscalationById(ds, ticketId, escalationId);
    if (!escalation) throw AppError.notFound("ESCALATION_NOT_FOUND", "Escalation not found");
    if (escalation.status !== "PENDING") {
      throw AppError.badRequest("ESCALATION_ALREADY_ACKNOWLEDGED", "This escalation has already been acknowledged");
    }

    escalation.status = "ACKNOWLEDGED";
    escalation.acknowledgedAt = new Date();
    escalation.acknowledgedBy = actor.id;

    const description = `Escalation to support group acknowledged`;
    await ds.transaction(async (manager) => {
      escalation.ticket = ticket;
      await manager.getRepository(TicketEscalation).save(escalation);
      await recordChange(manager, ticket, "escalation_acknowledged", description, actor, "TICKET_ESCALATION_ACKNOWLEDGED", null, null, meta);
    });

    const refs = await batchResolveReferences(referenceIdsFor([ticket]), assigneeIdsFor([ticket]));
    return composeFullDto(ds, ticket, refs, { includeInternal: true });
  },

  /**
   * PRD §20/§21 — a public comment (from either a customer or a support
   * user) or an internal note (support users only — the route layer is
   * what actually enforces that restriction, by which permission it
   * requires; this method just records whichever `isInternal` it's told).
   * Returns the comment alone, not the whole ticket, since the caller
   * already has the ticket open and is just appending to its comment list.
   */
  async addComment(
    ds: DataSource,
    customer: Customer,
    ticketId: string,
    input: { comment: string; isInternal: boolean },
    actor: TicketActor,
    meta: RequestMeta,
  ): Promise<TicketCommentDto> {
    const ticket = await ticketsRepository.findById(ds, ticketId);
    if (!ticket) throw AppError.notFound("TICKET_NOT_FOUND", "Ticket not found");
    if (!input.isInternal) await assertNotClosed(ticket);

    // Round-2 gap-fix (Tier 4 #9 "Rich text") — the one point every comment
    // and internal note passes through before being stored; see
    // sanitizeComment.ts's doc comment for the allow-list.
    const sanitizedComment = sanitizeCommentHtml(input.comment);

    const saved = await ds.transaction(async (manager) => {
      const comment = ticketsRepository.commentsRepo(manager).create({
        ticket,
        authorId: actor.id,
        authorName: actor.name,
        authorType: actor.type,
        isInternal: input.isInternal,
        comment: sanitizedComment,
      });
      const c = await ticketsRepository.saveComment(manager, comment);

      await recordChange(
        manager,
        ticket,
        input.isInternal ? "internal_note_added" : "comment_added",
        input.isInternal ? "Internal note added" : "Public comment added",
        actor,
        input.isInternal ? "TICKET_INTERNAL_NOTE_ADDED" : "TICKET_COMMENT_ADDED",
        null,
        null,
        meta,
      );
      if (!input.isInternal) {
        const data = { commentId: c.id, authorType: actor.type };
        await publish(manager, customer.id, "COMMENT_ADDED", ticket.id, data);
        if (actor.type === "tenant_user") await publish(manager, customer.id, "CUSTOMER_RESPONDED", ticket.id, data);
      }

      return c;
    });

    // PRD §27 "Comment added" (Sprint 8) — public comments only; an
    // internal note never reaches this notification, mirroring the same
    // customer-visibility boundary listComments({includeInternal:false})
    // already enforces for reads.
    if (!input.isInternal) {
      await notificationService.onCommentAdded(ds, customer, ticket, actor, sanitizedComment);
    }

    // Sprint 22 (SLA Lifecycle, development plan §1.3) — documented judgment
    // call on "what counts as a first response": the first *public* comment
    // a *vendor-side support user* posts. An internal note is never
    // communication back to the customer (PRD §21), and a customer's own
    // comment can't be their own ticket's "response" — see
    // `slaLifecycleService.completeResponse()`'s own doc comment. Best-effort,
    // same as every other SLA side-effect: a failure here never blocks the
    // comment itself from being saved and returned.
    if (!input.isInternal && actor.type === "vendor_user") {
      try {
        await slaLifecycleService.completeResponse(ds, ticket);
      } catch (err) {
        logger.error("SLA response-completion failed", { ticketId: ticket.id, error: err instanceof Error ? err.message : err });
      }
    }
    if (!input.isInternal && actor.type === "tenant_user") await ticketsService.onCustomerReply(ds, customer, ticket.id, meta);
    await dispatchOutbox(ds, customer);

    return {
      id: saved.id,
      authorId: saved.authorId,
      authorName: saved.authorName,
      authorType: saved.authorType,
      isInternal: saved.isInternal,
      comment: saved.comment,
      createdAt: saved.createdAt,
      updatedAt: saved.updatedAt,
    };
  },

  /**
   * Round-2 gap-fix (Tier 1 #2 "Comment edit") — author-restricted on both
   * portals (`opts.restrictToAuthorId`, same optional-restriction shape
   * `deleteAttachment` already established): nobody should be able to
   * silently rewrite what someone else said on a ticket, vendor side
   * included. `isInternal`/`authorId`/`authorType` never change — only the
   * text itself, re-sanitized the same way `addComment` sanitizes on
   * create.
   */
  /** PRD Phase 3 §9.4/§9.6 — a reply resumes a ticket waiting on the customer, and stops an auto-close countdown. */
  async onCustomerReply(ds: DataSource, customer: Customer, ticketId: string, meta: RequestMeta): Promise<void> {
    const ticket = await ticketsRepository.findById(ds, ticketId);
    if (!ticket) return;
    await autoCloseService.cancel(ds, ticketId);
    if ((await resolveStatusById(ticket.statusId)).code !== "PENDING_CUSTOMER") return;
    const target = await AppDataSource.getRepository(Status).findOne({ where: { code: "IN_PROGRESS", status: "active" } });
    if (!target) return;
    try {
      await ticketsService.changeStatus(ds, customer, ticketId, target.id, SYSTEM_ACTOR, new Set(), meta, {}, { source: "CUSTOMER_REPLY" });
    } catch (err) {
      logger.warn("Customer reply did not resume the ticket", { ticketId, reason: err instanceof Error ? err.message : err });
    }
  },

  async updateComment(
    ds: DataSource,
    ticketId: string,
    commentId: string,
    newComment: string,
    actor: TicketActor,
    meta: RequestMeta,
    opts: { restrictToAuthorId?: string } = {},
  ): Promise<TicketCommentDto> {
    const comment = await ticketsRepository.findCommentById(ds, ticketId, commentId);
    if (!comment) throw AppError.notFound("COMMENT_NOT_FOUND", "Comment not found");
    if (opts.restrictToAuthorId && comment.authorId !== opts.restrictToAuthorId) {
      throw AppError.forbidden("NOT_COMMENT_AUTHOR", "You can only edit a comment you wrote yourself");
    }

    const ticket = await ticketsRepository.findById(ds, ticketId);
    if (!ticket) throw AppError.notFound("TICKET_NOT_FOUND", "Ticket not found");
    if (!comment.isInternal) await assertNotClosed(ticket);

    comment.comment = sanitizeCommentHtml(newComment);

    const saved = await ds.transaction(async (manager) => {
      const c = await ticketsRepository.saveComment(manager, comment);
      await recordChange(
        manager,
        ticket,
        comment.isInternal ? "internal_note_edited" : "comment_edited",
        comment.isInternal ? "Internal note edited" : "Comment edited",
        actor,
        comment.isInternal ? "TICKET_INTERNAL_NOTE_UPDATED" : "TICKET_COMMENT_UPDATED",
        null,
        null,
        meta,
      );
      return c;
    });

    return {
      id: saved.id,
      authorId: saved.authorId,
      authorName: saved.authorName,
      authorType: saved.authorType,
      isInternal: saved.isInternal,
      comment: saved.comment,
      createdAt: saved.createdAt,
      updatedAt: saved.updatedAt,
    };
  },

  /**
   * Round-2 gap-fix (Tier 1 #2 "Comment delete") — same author restriction
   * as `updateComment`. Any attachment linked to this comment (Tier 4 #8)
   * reverts to a plain ticket-level attachment rather than being deleted
   * itself — see migrations/tenant/1700000001100-AddCommentAttachmentLink.ts.
   *
   * On Postgres/MySQL that's the DB's own `ON DELETE SET NULL` FK doing the
   * work. MSSQL can't carry that cascading action on this FK (see
   * `crossCascadeOnDelete()` in migration-utils.ts — "multiple cascade
   * paths", found live against the project's own remote MSSQL server in
   * Sprint 28), so the explicit `update()` below applies the identical
   * null-out in application code instead. It's a harmless no-op on
   * Postgres/MySQL (the DB has already done it, or is about to as part of
   * the same `DELETE`), and it's load-bearing on MSSQL — this keeps the
   * actual behavior identical across all three engines rather than letting
   * it depend on which one is deployed.
   */
  async deleteComment(
    ds: DataSource,
    ticketId: string,
    commentId: string,
    actor: TicketActor,
    meta: RequestMeta,
    opts: { restrictToAuthorId?: string } = {},
  ): Promise<void> {
    const comment = await ticketsRepository.findCommentById(ds, ticketId, commentId);
    if (!comment) throw AppError.notFound("COMMENT_NOT_FOUND", "Comment not found");
    if (opts.restrictToAuthorId && comment.authorId !== opts.restrictToAuthorId) {
      throw AppError.forbidden("NOT_COMMENT_AUTHOR", "You can only delete a comment you wrote yourself");
    }

    const ticket = await ticketsRepository.findById(ds, ticketId);
    if (!ticket) throw AppError.notFound("TICKET_NOT_FOUND", "Ticket not found");
    if (!comment.isInternal) await assertNotClosed(ticket);

    await ds.transaction(async (manager) => {
      await manager.getRepository(TicketAttachment).update({ commentId: comment.id }, { commentId: null });
      await ticketsRepository.removeComment(manager, comment);
      await recordChange(
        manager,
        ticket,
        comment.isInternal ? "internal_note_deleted" : "comment_deleted",
        comment.isInternal ? "Internal note deleted" : "Comment deleted",
        actor,
        comment.isInternal ? "TICKET_INTERNAL_NOTE_DELETED" : "TICKET_COMMENT_DELETED",
        null,
        null,
        meta,
      );
    });
  },
};
