import { Between, DataSource, LessThanOrEqual, MoreThanOrEqual } from "typeorm";
import { Ticket } from "../../entities/tenant/Ticket";
import { PortalReportFilter } from "./portal-reports.types";

/**
 * Round-3 gap-fix (finding #2, Sprint 17) — the tenant-scoped counterpart to
 * `dashboards.repository.ts`'s `fetchTenantTicketRows`. Same "no raw SQL
 * aggregates" discipline (see that file's header doc comment for the full
 * three-part rationale): fetch filtered, column-projected rows via `find()`,
 * reduce/group in application code in `portal-reports.service.ts`.
 *
 * Deliberately its own copy of the `dateRangeWhere()` helper, not an import
 * from `dashboards.repository.ts` — this project's established convention
 * (see `reports.service.ts`'s doc comment on `loadStatusFlags()`) is that
 * duplicating a few lines of pure, unlikely-to-drift logic beats a
 * cross-module dependency between two independent readers of the same table.
 */

export interface PortalReportTicketRow {
  id: string;
  ticketNumber: string;
  applicationId: string;
  priorityId: string;
  severityId: string;
  statusId: string;
  ticketTypeId: string;
  createdBy: string;
  createdAt: Date;
}

function dateRangeWhere(createdFrom?: Date, createdTo?: Date) {
  if (createdFrom && createdTo) return Between(createdFrom, createdTo);
  if (createdFrom) return MoreThanOrEqual(createdFrom);
  if (createdTo) return LessThanOrEqual(createdTo);
  return undefined;
}

export const portalReportsRepository = {
  /**
   * The caller's own tenant `Ticket` store, filtered per
   * `portalReportFilterSchema`. `scopeCreatedBy` is set by the controller's
   * `scopeFor()` helper for a `customer_user` (their own tickets only,
   * mirroring PRD §4's "View Customer Tickets: -" for that role) and left
   * `undefined` for a `customer_admin` (whole tenant, mirroring "View
   * Customer Tickets: ✓").
   */
  async fetchTenantTicketRows(ds: DataSource, filter: PortalReportFilter, scopeCreatedBy?: string): Promise<PortalReportTicketRow[]> {
    const where: Record<string, unknown> = {};
    if (filter.applicationId) where.applicationId = filter.applicationId;
    if (filter.statusId) where.statusId = filter.statusId;
    if (filter.priorityId) where.priorityId = filter.priorityId;
    if (filter.severityId) where.severityId = filter.severityId;
    if (filter.ticketTypeId) where.ticketTypeId = filter.ticketTypeId;
    if (scopeCreatedBy) where.createdBy = scopeCreatedBy;
    const createdAt = dateRangeWhere(filter.createdFrom, filter.createdTo);
    if (createdAt) where.createdAt = createdAt;

    const rows = await ds.getRepository(Ticket).find({
      select: {
        id: true,
        ticketNumber: true,
        applicationId: true,
        priorityId: true,
        severityId: true,
        statusId: true,
        ticketTypeId: true,
        createdBy: true,
        createdAt: true,
      },
      where,
    });
    return rows.map((r) => ({
      id: r.id,
      ticketNumber: r.ticketNumber,
      applicationId: r.applicationId,
      priorityId: r.priorityId,
      severityId: r.severityId,
      statusId: r.statusId,
      ticketTypeId: r.ticketTypeId,
      createdBy: r.createdBy,
      createdAt: r.createdAt,
    }));
  },
};
