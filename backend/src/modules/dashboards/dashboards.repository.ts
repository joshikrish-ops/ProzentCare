import { DataSource } from "typeorm";
import { Between, LessThanOrEqual, MoreThanOrEqual } from "typeorm";
import { Ticket } from "../../entities/tenant/Ticket";
import { SlaInstance } from "../../entities/tenant/SlaInstance";
import { TicketEscalation } from "../../entities/tenant/TicketEscalation";
import { SupportTicketIndex } from "../../entities/master/SupportTicketIndex";
import { SlaInstanceIndex, SlaState } from "../../entities/master/SlaInstanceIndex";
import { EscalationTriggerType } from "../../entities/master/EscalationRule";
import { AppDataSource } from "../../database/data-source";
import { CustomerDashboardFilter, SupportDashboardFilter } from "./dashboards.types";

/**
 * Every dashboard metric in this module (KPIs, distributions, trend,
 * aging) is computed by fetching a filtered, column-limited set of rows
 * once and reducing it in application code — deliberately not a SQL
 * `GROUP BY`/`COUNT(*)` aggregate query. Three reasons, all specific to
 * this codebase's own established discipline (development plan §1.9):
 *
 *  1. No aggregate query has ever been run against all three engines here
 *     before (`git grep getRawMany` turns up nothing) — raw-query column
 *     aliasing and date-bucketing behave differently enough across
 *     Postgres/MySQL/MSSQL drivers that introducing the *first* one for a
 *     dashboard, un-provable against a real MSSQL server in this sandbox,
 *     is a needless risk this sprint doesn't have to take.
 *  2. "Bucket by day" (the trend chart) and "bucket by ticket age" (the
 *     aging chart) both need date arithmetic that has no portable SQL
 *     expression across all three engines without an engine-aware helper —
 *     exactly the kind of thing this project's own `migration-utils.ts`
 *     was built to avoid needing in the first place. Doing it in JS after
 *     fetching plain `Date` columns sidesteps the whole problem.
 *  3. Ticket volume in Phase 1 is bounded by design (one support
 *     organization's backlog, not a data-warehouse workload) — reducing a
 *     few hundred/thousand narrow rows in memory is materially simpler
 *     than debugging a raw aggregate query on an engine nobody in this
 *     sandbox can run live.
 *
 * If ticket volume ever outgrows this, the fix is a materialized rollup
 * table written alongside `supportTicketIndexService`'s existing
 * write-time sync — the same "denormalize at write time, read the
 * denormalization" shape already used for the cross-customer queue —
 * not a raw aggregate query bolted onto live ticket rows.
 */

export interface TicketDashboardRow {
  id: string;
  statusId: string;
  priorityId: string;
  severityId: string;
  applicationId: string;
  assignedTo: string | null;
  createdAt: Date;
}

export interface IndexDashboardRow {
  ticketId: string;
  customerId: string;
  customerName: string;
  applicationId: string;
  applicationName: string;
  priorityCode: string;
  severityCode: string;
  statusId: string;
  statusCode: string;
  assigneeId: string | null;
  assigneeName: string | null;
  createdAt: Date;
  supportLevelId?: string | null;
}

function dateRangeWhere(createdFrom?: Date, createdTo?: Date) {
  if (createdFrom && createdTo) return Between(createdFrom, createdTo);
  if (createdFrom) return MoreThanOrEqual(createdFrom);
  if (createdTo) return LessThanOrEqual(createdTo);
  return undefined;
}

/**
 * Sprint 26 (Dashboards) — the shape `dashboards.service.ts`'s SLA KPI/trend
 * helpers reduce, whichever store it came from (tenant `SlaInstance` for the
 * Customer Dashboard, master `SlaInstanceIndex` for Support/Admin). Same
 * "fetch a filtered, column-limited row set once, reduce in JS" discipline
 * as every other metric in this module (see this file's own header comment)
 * — an SLA cycle's terminal-state and due-date math has no portable SQL
 * aggregate across all three engines any more than ticket-age bucketing
 * does.
 */
export interface SlaDashboardRow {
  responseState: SlaState;
  resolutionState: SlaState;
  responseDueAt: Date | null;
  resolutionDueAt: Date | null;
  /** The best available proxy for "when this cycle last changed state" — see dashboards.service.ts's breach-trend doc comment for why this, not a dedicated "breached at" timestamp neither store has, is what a breach trend buckets by. */
  updatedAt: Date;
  createdAt?: Date;
  respondedAt?: Date | null;
  resolvedAt?: Date | null;
}

export interface EscalationDashboardRow {
  ticketId: string;
  triggerType: EscalationTriggerType;
  triggeredAt: Date;
}

export const dashboardsRepository = {
  /** Customer Dashboard (PRD §29) — the caller's own tenant store, filtered per `customerDashboardFilterSchema`. */
  async fetchTenantTicketRows(ds: DataSource, filter: CustomerDashboardFilter): Promise<TicketDashboardRow[]> {
    const where: Record<string, unknown> = {};
    if (filter.applicationId) where.applicationId = filter.applicationId;
    if (filter.statusId) where.statusId = filter.statusId;
    if (filter.priorityId) where.priorityId = filter.priorityId;
    if (filter.severityId) where.severityId = filter.severityId;
    const createdAt = dateRangeWhere(filter.createdFrom, filter.createdTo);
    if (createdAt) where.createdAt = createdAt;

    const rows = await ds.getRepository(Ticket).find({
      select: { id: true, statusId: true, priorityId: true, severityId: true, applicationId: true, assignedTo: true, createdAt: true },
      where,
    });
    return rows.map((r) => ({
      id: r.id,
      statusId: r.statusId,
      priorityId: r.priorityId,
      severityId: r.severityId,
      applicationId: r.applicationId,
      assignedTo: r.assignedTo ?? null,
      createdAt: r.createdAt,
    }));
  },

  /** Support/Admin Dashboards (PRD §30/§26.1) — the master-store cross-customer index, filtered per `supportDashboardFilterSchema`. */
  async fetchIndexRows(filter: SupportDashboardFilter): Promise<IndexDashboardRow[]> {
    const where: Record<string, unknown> = {};
    if (filter.customerId) where.customerId = filter.customerId;
    if (filter.applicationId) where.applicationId = filter.applicationId;
    const createdAt = dateRangeWhere(filter.createdFrom, filter.createdTo);
    if (createdAt) where.createdAt = createdAt;

    const rows = await AppDataSource.getRepository(SupportTicketIndex).find({ where });
    return rows.map((r) => ({
      ticketId: r.ticketId,
      customerId: r.customerId,
      customerName: r.customerName,
      applicationId: r.applicationId,
      applicationName: r.applicationName,
      priorityCode: r.priorityCode,
      severityCode: r.severityCode,
      statusId: r.statusId,
      statusCode: r.statusCode,
      assigneeId: r.assigneeId ?? null,
      assigneeName: r.assigneeName ?? null,
      createdAt: r.createdAt,
      supportLevelId: r.supportLevelId ?? null,
    }));
  },

  /** Every row of the master `support_ticket_index`, unfiltered — the Admin Dashboard's "Open Tickets"/"Closed Tickets" counts (PRD §26.1) are whole-platform, not scoped to any filter. */
  async fetchAllIndexRows(): Promise<Pick<IndexDashboardRow, "statusId" | "supportLevelId">[]> {
    return AppDataSource.getRepository(SupportTicketIndex).find({ select: { statusId: true, supportLevelId: true } });
  },

  /** Customer Dashboard's SLA section — this tenant's own `sla_instances`, every cycle (not just the currently-active one), filtered on `createdAt` per `customerDashboardFilterSchema`'s existing date-range fields. Not scoped by application/status/priority/severity: an SLA cycle's own compliance is a ticket-cycle-level fact, and none of those four filters exist on `SlaInstance` itself without joining back to `Ticket` — a scoped decision, not an oversight, consistent with this module's "reduce a bounded row set in JS" philosophy over adding a join for a metric this codebase doesn't otherwise slice that finely. */
  async fetchTenantSlaInstanceRows(ds: DataSource, filter: Pick<CustomerDashboardFilter, "createdFrom" | "createdTo">): Promise<SlaDashboardRow[]> {
    const where: Record<string, unknown> = {};
    const createdAt = dateRangeWhere(filter.createdFrom, filter.createdTo);
    if (createdAt) where.createdAt = createdAt;

    const rows = await ds.getRepository(SlaInstance).find({
      select: { responseState: true, resolutionState: true, responseDueAt: true, resolutionDueAt: true, updatedAt: true, createdAt: true, respondedAt: true, resolvedAt: true },
      where,
    });
    return rows.map((r) => ({
      responseState: r.responseState,
      resolutionState: r.resolutionState,
      responseDueAt: r.responseDueAt ?? null,
      resolutionDueAt: r.resolutionDueAt ?? null,
      updatedAt: r.updatedAt,
      createdAt: r.createdAt,
      respondedAt: r.respondedAt ?? null,
      resolvedAt: r.resolvedAt ?? null,
    }));
  },

  /** Customer Dashboard's escalation section — this tenant's own `ticket_escalations`, filtered on `triggeredAt` using the same `createdFrom`/`createdTo` filter fields (an escalation's own trigger time, not the ticket's creation time, is the meaningful date to filter an escalation trend by). */
  async fetchTenantEscalationRows(ds: DataSource, filter: Pick<CustomerDashboardFilter, "createdFrom" | "createdTo">): Promise<EscalationDashboardRow[]> {
    const where: Record<string, unknown> = {};
    const triggeredAt = dateRangeWhere(filter.createdFrom, filter.createdTo);
    if (triggeredAt) where.triggeredAt = triggeredAt;

    const rows = await ds.getRepository(TicketEscalation).find({
      relations: { ticket: true },
      select: { triggerType: true, triggeredAt: true, ticket: { id: true } },
      where,
    });
    return rows.map((r) => ({ ticketId: r.ticket.id, triggerType: r.triggerType, triggeredAt: r.triggeredAt }));
  },

  /**
   * Support Dashboard's SLA section — the master `sla_instance_index`
   * (development plan §1.2), filtered by `customerId` and `createdAt` per
   * `supportDashboardFilterSchema`. `applicationId` is deliberately not
   * applied here: `SlaInstanceIndex` doesn't denormalize an application id
   * at all (see that entity's own field list) — adding one purely for this
   * section's filter would mean a new migration column synced from a
   * fourth call site for a metric this sprint's own scope line doesn't
   * call out as needing per-application granularity. Flagged here, not
   * silently applied as if it narrowed the results.
   */
  async fetchSlaIndexRows(filter: Pick<SupportDashboardFilter, "customerId" | "createdFrom" | "createdTo">): Promise<SlaDashboardRow[]> {
    const where: Record<string, unknown> = {};
    if (filter.customerId) where.customerId = filter.customerId;
    const createdAt = dateRangeWhere(filter.createdFrom, filter.createdTo);
    if (createdAt) where.createdAt = createdAt;

    const rows = await AppDataSource.getRepository(SlaInstanceIndex).find({
      select: { responseState: true, resolutionState: true, responseDueAt: true, resolutionDueAt: true, updatedAt: true, createdAt: true, respondedAt: true, resolvedAt: true },
      where,
    });
    return rows.map((r) => ({
      responseState: r.responseState,
      resolutionState: r.resolutionState,
      responseDueAt: r.responseDueAt ?? null,
      resolutionDueAt: r.resolutionDueAt ?? null,
      updatedAt: r.updatedAt,
      createdAt: r.createdAt,
      respondedAt: r.respondedAt ?? null,
      resolvedAt: r.resolvedAt ?? null,
    }));
  },

  /** Admin Dashboard's SLA section — every `sla_instance_index` row, unfiltered, same whole-platform convention as `fetchAllIndexRows()`. */
  async fetchAllSlaIndexRows(): Promise<SlaDashboardRow[]> {
    const rows = await AppDataSource.getRepository(SlaInstanceIndex).find({
      select: { responseState: true, resolutionState: true, responseDueAt: true, resolutionDueAt: true, updatedAt: true, createdAt: true, respondedAt: true, resolvedAt: true },
    });
    return rows.map((r) => ({
      responseState: r.responseState,
      resolutionState: r.resolutionState,
      responseDueAt: r.responseDueAt ?? null,
      resolutionDueAt: r.resolutionDueAt ?? null,
      updatedAt: r.updatedAt,
      createdAt: r.createdAt,
      respondedAt: r.respondedAt ?? null,
      resolvedAt: r.resolvedAt ?? null,
    }));
  },

  /** Support Dashboard's escalation section — every `support_ticket_index` row that's ever been escalated (`escalationLevel > 0`), filtered per `supportDashboardFilterSchema`. Bucketing this by `lastEscalatedAt` (dashboards.service.ts) means a ticket escalated more than once in the window contributes only its most recent escalation — see the `AddEscalationFieldsToSupportTicketIndex` migration's doc comment for why this trade-off was made instead of a third master-store index table logging every event. */
  async fetchEscalatedIndexRows(filter: Pick<SupportDashboardFilter, "customerId" | "applicationId" | "createdFrom" | "createdTo">): Promise<{ lastEscalatedAt: Date | null }[]> {
    const where: Record<string, unknown> = { escalationLevel: MoreThanOrEqual(1) };
    if (filter.customerId) where.customerId = filter.customerId;
    if (filter.applicationId) where.applicationId = filter.applicationId;
    const createdAt = dateRangeWhere(filter.createdFrom, filter.createdTo);
    if (createdAt) where.createdAt = createdAt;

    const rows = await AppDataSource.getRepository(SupportTicketIndex).find({ select: { lastEscalatedAt: true }, where });
    return rows.map((r) => ({ lastEscalatedAt: r.lastEscalatedAt ?? null }));
  },

  /** Admin Dashboard's "Escalated Tickets" KPI — a whole-platform count, no trend chart on that screen (it has none today — see dashboards.service.ts's doc comment), so only the count is needed. */
  async countAllEscalatedIndexRows(): Promise<number> {
    return AppDataSource.getRepository(SupportTicketIndex).count({ where: { escalationLevel: MoreThanOrEqual(1) } });
  },
};
