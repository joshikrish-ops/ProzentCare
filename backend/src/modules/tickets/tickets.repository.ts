import { DataSource, EntityManager } from "typeorm";
import { Ticket } from "../../entities/tenant/Ticket";
import { TicketAttachment } from "../../entities/tenant/TicketAttachment";
import { TicketHistory } from "../../entities/tenant/TicketHistory";
import { TicketComment } from "../../entities/tenant/TicketComment";
import { TicketEscalation } from "../../entities/tenant/TicketEscalation";
import { AuditLog } from "../../entities/tenant/AuditLog";
import { PaginationQuery } from "../../utils/pagination";

const ALLOWED_SORT_COLUMNS = new Set(["ticketNumber", "summary", "createdAt", "updatedAt"]);

export interface TicketListFilter {
  applicationId?: string;
  statusId?: string;
  priorityId?: string;
  severityId?: string;
  /** Sprint 6 — used by the support-side single-customer ticket list only (the customer portal has no reason to filter its own tickets by assignee id). */
  assignedTo?: string;
  /** Round-3 gap-fix — PRD §24.4/§32, parity with the vendor Queue's equivalent filters. */
  ticketTypeId?: string;
  createdFrom?: Date;
  createdTo?: Date;
  updatedFrom?: Date;
  updatedTo?: Date;
}

/**
 * `DataSource` outside a transaction, or the `EntityManager` handed to a
 * `ds.transaction(async (manager) => ...)` callback — both expose
 * `.getRepository()` with the same signature, so every write below can run
 * either standalone or as part of tickets.service.ts's create() transaction
 * (ticket + history + attachments must all land or none of them do — see
 * that function's comment) without two copies of this repository.
 */
type DsOrManager = DataSource | EntityManager;

/**
 * Every method here takes the caller's own `ds` (tenant DataSource, or a
 * transaction's EntityManager) — exactly the customer-users.repository.ts
 * pattern from Sprint 3 — since a ticket has no meaning outside "which
 * customer's tenant store." There is deliberately no bare `AppDataSource`
 * import anywhere in this file.
 */
export const ticketsRepository = {
  repo: (ds: DsOrManager) => ds.getRepository(Ticket),
  attachmentsRepo: (ds: DsOrManager) => ds.getRepository(TicketAttachment),
  historyRepo: (ds: DsOrManager) => ds.getRepository(TicketHistory),
  commentsRepo: (ds: DsOrManager) => ds.getRepository(TicketComment),
  escalationsRepo: (ds: DsOrManager) => ds.getRepository(TicketEscalation),
  auditRepo: (ds: DsOrManager) => ds.getRepository(AuditLog),

  /** See users.repository.ts (Sprint 2) for the LOWER()-search portability notes this mirrors. */
  async list(ds: DsOrManager, query: PaginationQuery, filter: TicketListFilter) {
    const sortBy = ALLOWED_SORT_COLUMNS.has(query.sortBy ?? "") ? query.sortBy! : "createdAt";
    const qb = ticketsRepository.repo(ds).createQueryBuilder("ticket");

    if (query.search) {
      qb.andWhere("(LOWER(ticket.ticket_number) LIKE LOWER(:search) OR LOWER(ticket.summary) LIKE LOWER(:search) OR LOWER(ticket.description) LIKE LOWER(:search))", {
        search: `%${query.search}%`,
      });
    }
    if (filter.applicationId) qb.andWhere("ticket.application_id = :applicationId", { applicationId: filter.applicationId });
    if (filter.statusId) qb.andWhere("ticket.status_id = :statusId", { statusId: filter.statusId });
    if (filter.priorityId) qb.andWhere("ticket.priority_id = :priorityId", { priorityId: filter.priorityId });
    if (filter.severityId) qb.andWhere("ticket.severity_id = :severityId", { severityId: filter.severityId });
    if (filter.assignedTo) qb.andWhere("ticket.assigned_to = :assignedTo", { assignedTo: filter.assignedTo });
    if (filter.ticketTypeId) qb.andWhere("ticket.ticket_type_id = :ticketTypeId", { ticketTypeId: filter.ticketTypeId });
    if (filter.createdFrom) qb.andWhere("ticket.created_at >= :createdFrom", { createdFrom: filter.createdFrom });
    if (filter.createdTo) qb.andWhere("ticket.created_at <= :createdTo", { createdTo: filter.createdTo });
    if (filter.updatedFrom) qb.andWhere("ticket.updated_at >= :updatedFrom", { updatedFrom: filter.updatedFrom });
    if (filter.updatedTo) qb.andWhere("ticket.updated_at <= :updatedTo", { updatedTo: filter.updatedTo });

    qb.orderBy(`ticket.${sortBy}`, query.sortDir)
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  },

  findById(ds: DsOrManager, id: string) {
    return ticketsRepository.repo(ds).findOne({ where: { id } });
  },

  save(ds: DsOrManager, ticket: Ticket) {
    return ticketsRepository.repo(ds).save(ticket);
  },

  listAttachments(ds: DsOrManager, ticketId: string) {
    return ticketsRepository
      .attachmentsRepo(ds)
      .find({ where: { ticket: { id: ticketId } }, order: { createdAt: "ASC" } });
  },

  findAttachmentById(ds: DsOrManager, ticketId: string, attachmentId: string) {
    return ticketsRepository
      .attachmentsRepo(ds)
      .findOne({ where: { id: attachmentId, ticket: { id: ticketId } }, relations: ["ticket"] });
  },

  saveAttachment(ds: DsOrManager, attachment: TicketAttachment) {
    return ticketsRepository.attachmentsRepo(ds).save(attachment);
  },

  /** PRD §23 "Delete where permitted" — the DB-row half; the caller (tickets.service.ts's `deleteAttachment`) is responsible for removing the underlying file via `storageProvider.delete()` first. */
  removeAttachment(ds: DsOrManager, attachment: TicketAttachment) {
    return ticketsRepository.attachmentsRepo(ds).remove(attachment);
  },

  listHistory(ds: DsOrManager, ticketId: string) {
    return ticketsRepository
      .historyRepo(ds)
      .find({ where: { ticket: { id: ticketId } }, order: { createdAt: "ASC" } });
  },

  saveHistory(ds: DsOrManager, event: TicketHistory) {
    return ticketsRepository.historyRepo(ds).save(event);
  },

  /**
   * `includeInternal: false` is the ONE enforcement point behind "internal
   * notes never visible to customers — enforce this at the query layer, not
   * just the UI" (development plan's Sprint 6 note) — see TicketComment.ts's
   * doc comment. Every caller on the `authenticateTenant` (customer-portal)
   * side must pass `false`; only the vendor `authenticate`-gated support
   * routes ever pass `true`.
   */
  listComments(ds: DsOrManager, ticketId: string, opts: { includeInternal: boolean }) {
    return ticketsRepository.commentsRepo(ds).find({
      where: opts.includeInternal ? { ticket: { id: ticketId } } : { ticket: { id: ticketId }, isInternal: false },
      order: { createdAt: "ASC" },
    });
  },

  saveComment(ds: DsOrManager, comment: TicketComment) {
    return ticketsRepository.commentsRepo(ds).save(comment);
  },

  /** Round-2 gap-fix (Tier 1 #2) — scoped to the ticket the caller already believes this comment belongs to, same "no cross-ticket id guessing" shape as `findAttachmentById`. */
  findCommentById(ds: DsOrManager, ticketId: string, commentId: string) {
    return ticketsRepository.commentsRepo(ds).findOne({ where: { id: commentId, ticket: { id: ticketId } } });
  },

  /** Round-2 gap-fix (Tier 1 #2) — the DB-row half of a comment delete; any attachment linked to it reverts to a plain ticket-level attachment via the `ON DELETE SET NULL` FK, not a cascading delete (see migrations/tenant/1700000001100-AddCommentAttachmentLink.ts). */
  removeComment(ds: DsOrManager, comment: TicketComment) {
    return ticketsRepository.commentsRepo(ds).remove(comment);
  },

  saveAudit(ds: DsOrManager, entry: AuditLog) {
    return ticketsRepository.auditRepo(ds).save(entry);
  },

  /** Sprint 25 (Automatic Escalation) — the ticket detail screen's escalation-history list, newest first (mirrors `TicketEscalation.ts`'s own read pattern intent, unused until now). */
  listEscalations(ds: DsOrManager, ticketId: string) {
    return ticketsRepository
      .escalationsRepo(ds)
      .find({ where: { ticket: { id: ticketId } }, order: { triggeredAt: "DESC" } });
  },

  /** Scoped to the ticket the caller already believes it belongs to — same "no cross-ticket id guessing" shape as `findCommentById`/`findAttachmentById`. */
  findEscalationById(ds: DsOrManager, ticketId: string, escalationId: string) {
    return ticketsRepository.escalationsRepo(ds).findOne({ where: { id: escalationId, ticket: { id: ticketId } } });
  },

  saveEscalation(ds: DsOrManager, escalation: TicketEscalation) {
    return ticketsRepository.escalationsRepo(ds).save(escalation);
  },
};
