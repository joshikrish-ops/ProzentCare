import { Between, LessThanOrEqual, MoreThanOrEqual } from "typeorm";
import { AppDataSource } from "../../database/data-source";
import { SupportTicketIndex } from "../../entities/master/SupportTicketIndex";
import { ReportFilter } from "./reports.types";

function dateRangeWhere(createdFrom?: Date, createdTo?: Date) {
  if (createdFrom && createdTo) return Between(createdFrom, createdTo);
  if (createdFrom) return MoreThanOrEqual(createdFrom);
  if (createdTo) return LessThanOrEqual(createdTo);
  return undefined;
}

/**
 * Every report reads the same master-store cross-customer index
 * `dashboards.repository.ts`/`support-tickets.repository.ts` already
 * read from — one more reader of an established table, not a new
 * cross-tenant fan-out. Filter field names deliberately match
 * `support-tickets.repository.ts`'s `SupportQueueFilter` exactly (PRD
 * §32's Advanced Search field set), so a report and the Ticket Queue can
 * one day share a single filter bar component on the frontend.
 */
export const reportsRepository = {
  async fetchIndexRows(filter: ReportFilter): Promise<SupportTicketIndex[]> {
    const where: Record<string, unknown> = {};
    if (filter.customerId) where.customerId = filter.customerId;
    if (filter.applicationId) where.applicationId = filter.applicationId;
    if (filter.statusId) where.statusId = filter.statusId;
    if (filter.priorityId) where.priorityId = filter.priorityId;
    if (filter.severityId) where.severityId = filter.severityId;
    if (filter.ticketTypeId) where.ticketTypeId = filter.ticketTypeId;
    if (filter.assigneeId) where.assigneeId = filter.assigneeId;
    const createdAt = dateRangeWhere(filter.createdFrom, filter.createdTo);
    if (createdAt) where.createdAt = createdAt;

    return AppDataSource.getRepository(SupportTicketIndex).find({ where });
  },
};
