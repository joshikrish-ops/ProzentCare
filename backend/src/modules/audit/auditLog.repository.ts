import { Between, LessThanOrEqual, MoreThanOrEqual } from "typeorm";
import { AppDataSource } from "../../database/data-source";
import { AuditLog } from "../../entities/master/AuditLog";
import { buildPaginatedResult, PaginatedResult, PaginationQuery } from "../../utils/pagination";
import { AuditLogFilter } from "./auditLog.types";

function dateRangeWhere(createdFrom?: Date, createdTo?: Date) {
  if (createdFrom && createdTo) return Between(createdFrom, createdTo);
  if (createdFrom) return MoreThanOrEqual(createdFrom);
  if (createdTo) return LessThanOrEqual(createdTo);
  return undefined;
}

export const auditLogRepository = {
  repo: () => AppDataSource.getRepository(AuditLog),

  save(entry: AuditLog) {
    return this.repo().save(entry);
  },

  async list(query: PaginationQuery, filter: AuditLogFilter): Promise<PaginatedResult<AuditLog>> {
    const where: Record<string, unknown> = {};
    if (filter.userId) where.userId = filter.userId;
    if (filter.action) where.action = filter.action;
    if (filter.entityType) where.entityType = filter.entityType;
    const createdAt = dateRangeWhere(filter.createdFrom, filter.createdTo);
    if (createdAt) where.createdAt = createdAt;

    const [items, total] = await this.repo().findAndCount({
      where,
      order: { createdAt: "DESC" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    });
    return buildPaginatedResult(items, total, query.page, query.pageSize);
  },

  /** Same filter, unpaginated — CSV export (PRD §31's export requirement, applied to the audit log too). Capped so an unbounded filter can't build an unbounded file; the Audit Viewer's own date-range filter is the intended way to scope a real export. */
  async listAllForExport(filter: AuditLogFilter, limit: number): Promise<AuditLog[]> {
    const where: Record<string, unknown> = {};
    if (filter.userId) where.userId = filter.userId;
    if (filter.action) where.action = filter.action;
    if (filter.entityType) where.entityType = filter.entityType;
    const createdAt = dateRangeWhere(filter.createdFrom, filter.createdTo);
    if (createdAt) where.createdAt = createdAt;

    return this.repo().find({ where, order: { createdAt: "DESC" }, take: limit });
  },
};
