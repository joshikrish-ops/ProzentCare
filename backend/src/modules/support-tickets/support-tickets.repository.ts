import { AppDataSource } from "../../database/data-source";
import { SupportTicketIndex } from "../../entities/master/SupportTicketIndex";
import { User } from "../../entities/master/User";
import { PaginationQuery } from "../../utils/pagination";
import { ASSIGNABLE_ROLE_NAMES } from "../tickets/referenceLookup";

const ALLOWED_SORT_COLUMNS = new Set([
  "ticketNumber", "summary", "customerName", "applicationName", "priorityCode", "severityCode", "statusCode", "assigneeName", "createdAt", "updatedAt",
]);

export interface SupportQueueFilter {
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
  /** PRD §25.2's "Date" filter — matches on `created_at`, inclusive on both ends. */
  createdFrom?: Date;
  createdTo?: Date;
  /** Round-2 gap-fix (Tier 1 #4) — matches on `updated_at`, same inclusive-both-ends treatment. */
  updatedFrom?: Date;
  updatedTo?: Date;
  /** Sprint 23 (SLA UI) — see `SLA_AT_RISK_LEAD_MINUTES`'s doc comment below for what "AT_RISK" means here. */
  slaStatus?: "AT_RISK" | "BREACHED" | "NOT_ASSIGNED";
  supportLevelId?: string;
  slaPolicyId?: string;
  escalated?: "true" | "false";
  dueBefore?: Date;
}

/**
 * Sprint 23 (SLA UI) judgment call — `support_ticket_index` only denormalizes
 * each dimension's current *state* and *due date* (see the
 * `AddSlaFieldsToSupportTicketIndex` migration's doc comment), not the SLA
 * policy's total window (`timeMinutes`), which stays tenant-side on
 * `SlaInstance`/`SlaPolicyVersion`. That's what the frontend's
 * `elapsedPercent()` uses to compute "X% through the window" for a single
 * ticket's own SLA panel — but the Ticket Queue needs to filter/sort
 * *across every customer* from this one master row, so it can't do that
 * same percent-of-window math without a tenant lookup per row (exactly the
 * fan-out this index exists to avoid).
 *
 * Instead, "At Risk" here is a simpler, fixed-lead-time approximation: a
 * dimension that is still `RUNNING` (not yet breached, not paused) with its
 * due date inside the next `SLA_AT_RISK_LEAD_MINUTES` minutes. This mirrors
 * the same "approximation over exact, in exchange for staying denormalized"
 * trade-off already made for the SLA Worker's warning-offset check and the
 * frontend's due-date-based progress bar — see this module's PRD/plan
 * cross-reference in `support-tickets.service.ts`.
 */
export const SLA_AT_RISK_LEAD_MINUTES = 60;

/**
 * PRD §25.2's cross-customer "Ticket Queue" — the one query the whole
 * schema-per-tenant / master-store-index design (development plan §1.1)
 * exists to make cheap: a `SELECT` against this one master-store table
 * instead of fanning out across every customer's own tenant database. This
 * repository only ever reads `support_ticket_index` — it never writes it
 * (modules/tickets/supportTicketIndexService.ts is the only writer, kept in
 * sync by modules/tickets/tickets.service.ts's mutation methods) and it
 * never touches a tenant connection at all, unlike modules/tickets's own
 * repository.
 */
export const supportTicketsRepository = {
  async listQueue(query: PaginationQuery, filter: SupportQueueFilter) {
    const sortBy = ALLOWED_SORT_COLUMNS.has(query.sortBy ?? "") ? query.sortBy! : "createdAt";
    const qb = AppDataSource.getRepository(SupportTicketIndex).createQueryBuilder("t");

    if (query.search) {
      // Round-2 gap-fix (Tier 4 #10) — description now participates in the
      // same keyword search as ticket number/summary, via the capped
      // `description_excerpt` projection (see SupportTicketIndex.ts). A
      // `NULL` excerpt (a pre-Sprint-13 row never re-synced) just never
      // matches — LIKE against NULL is falsy, not an error, on every engine.
      qb.andWhere(
        "(LOWER(t.ticket_number) LIKE LOWER(:search) OR LOWER(t.summary) LIKE LOWER(:search) OR LOWER(t.description_excerpt) LIKE LOWER(:search))",
        { search: `%${query.search}%` },
      );
    }
    if (filter.customerId) qb.andWhere("t.customer_id = :customerId", { customerId: filter.customerId });
    if (filter.applicationId) qb.andWhere("t.application_id = :applicationId", { applicationId: filter.applicationId });
    if (filter.moduleId) qb.andWhere("t.module_id = :moduleId", { moduleId: filter.moduleId });
    if (filter.statusId) qb.andWhere("t.status_id = :statusId", { statusId: filter.statusId });
    if (filter.priorityId) qb.andWhere("t.priority_id = :priorityId", { priorityId: filter.priorityId });
    if (filter.severityId) qb.andWhere("t.severity_id = :severityId", { severityId: filter.severityId });
    if (filter.ticketTypeId) qb.andWhere("t.ticket_type_id = :ticketTypeId", { ticketTypeId: filter.ticketTypeId });
    if (filter.categoryId) qb.andWhere("t.category_id = :categoryId", { categoryId: filter.categoryId });
    if (filter.assigneeId) qb.andWhere("t.assignee_id = :assigneeId", { assigneeId: filter.assigneeId });
    if (filter.createdFrom) qb.andWhere("t.created_at >= :createdFrom", { createdFrom: filter.createdFrom });
    if (filter.createdTo) qb.andWhere("t.created_at <= :createdTo", { createdTo: filter.createdTo });
    if (filter.updatedFrom) qb.andWhere("t.updated_at >= :updatedFrom", { updatedFrom: filter.updatedFrom });
    if (filter.updatedTo) qb.andWhere("t.updated_at <= :updatedTo", { updatedTo: filter.updatedTo });
    if (filter.supportLevelId) qb.andWhere("t.support_level_id = :supportLevelId", { supportLevelId: filter.supportLevelId });
    if (filter.slaPolicyId) qb.andWhere("t.sla_policy_id = :slaPolicyId", { slaPolicyId: filter.slaPolicyId });
    if (filter.escalated) qb.andWhere(filter.escalated === "true" ? "t.escalation_level > 0" : "t.escalation_level = 0");
    if (filter.dueBefore) {
      qb.andWhere("(t.sla_resolution_state IN (:...open) AND t.sla_resolution_due_at <= :dueBefore)", {
        open: ["RUNNING", "PAUSED", "BREACHED"],
        dueBefore: filter.dueBefore,
      });
    }
    if (filter.slaStatus === "NOT_ASSIGNED") {
      qb.andWhere("t.sla_policy_id IS NULL");
    } else if (filter.slaStatus === "BREACHED") {
      qb.andWhere("(t.sla_response_state = :breached OR t.sla_resolution_state = :breached)", { breached: "BREACHED" });
    } else if (filter.slaStatus === "AT_RISK") {
      const atRiskBy = new Date(Date.now() + SLA_AT_RISK_LEAD_MINUTES * 60_000);
      qb.andWhere(
        "((t.sla_response_state = :running AND t.sla_response_due_at <= :atRiskBy) OR (t.sla_resolution_state = :running AND t.sla_resolution_due_at <= :atRiskBy))",
        { running: "RUNNING", atRiskBy },
      );
    }

    qb.orderBy(`t.${sortBy}`, query.sortDir)
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  },

  /** PRD §19/§25.3's assignment-target dropdown — see referenceLookup.ts's `ASSIGNABLE_ROLE_NAMES` for why not "every active vendor user." */
  async listAssignableUsers(): Promise<User[]> {
    return AppDataSource.getRepository(User)
      .createQueryBuilder("user")
      .leftJoinAndSelect("user.role", "role")
      .where("user.status = :status", { status: "active" })
      .andWhere("role.name IN (:...names)", { names: [...ASSIGNABLE_ROLE_NAMES] })
      .orderBy("user.first_name", "ASC")
      .getMany();
  },
};
