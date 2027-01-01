import { Request } from "express";
import { AppDataSource } from "../../database/data-source";
import { AuditLog } from "../../entities/master/AuditLog";
import { logger } from "../../config/logger";
import { PaginatedResult, PaginationQuery } from "../../utils/pagination";
import { toCsv } from "../../utils/csv";
import { auditLogRepository } from "./auditLog.repository";
import { AuditActor, AuditContext, AuditLogDto, AuditLogFilter, RecordAuditLogInput } from "./auditLog.types";

const EXPORT_ROW_LIMIT = 10_000;

function toDto(entry: AuditLog): AuditLogDto {
  return {
    id: entry.id,
    userId: entry.userId ?? null,
    userName: entry.userName ?? null,
    userEmail: entry.userEmail ?? null,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    oldValue: entry.oldValue ?? null,
    newValue: entry.newValue ?? null,
    ipAddress: entry.ipAddress ?? null,
    userAgent: entry.userAgent ?? null,
    createdAt: entry.createdAt,
  };
}

/** `JSON.stringify` guarded against a circular/unserializable value ever turning a write into a 500 — this is a side effect, never the reason a request fails (same discipline as `notificationService`/`supportTicketIndexService`). */
function safeStringify(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/**
 * The master-store counterpart to `modules/tickets/tickets.service.ts`'s
 * `recordChange()` — same "never let a compliance-record write fail the
 * request it's recording" discipline, called from controllers (not
 * services) for the events `entities/master/AuditLog.ts` documents,
 * because those controllers already have `req` and `req.user` on hand and
 * none of them share a transaction the way a ticket mutation's history +
 * audit pair does. This is a deliberate simplification versus the
 * ticket-side `recordChange()`: it records the actor, action, and
 * resulting state, not a full before/after diff — PRD §33's "Old Value"/
 * "New Value" fields are used where a caller already has both cheaply
 * (e.g. none of this cut's call sites re-fetch an entity purely to diff
 * it), not manufactured for every field of every entity.
 */
export const auditLogService = {
  async record(input: RecordAuditLogInput): Promise<void> {
    try {
      const repo = AppDataSource.getRepository(AuditLog);
      await repo.save(
        repo.create({
          userId: input.actor?.id ?? null,
          userName: input.actor?.name ?? null,
          userEmail: input.actor?.email ?? null,
          action: input.action,
          entityType: input.entityType,
          entityId: input.entityId ?? null,
          oldValue: safeStringify(input.oldValue),
          newValue: safeStringify(input.newValue),
          ipAddress: input.context?.ipAddress ?? null,
          userAgent: input.context?.userAgent ?? null,
        }),
      );
    } catch (err) {
      logger.error("Failed to write audit log entry", {
        error: err instanceof Error ? err.message : err,
        action: input.action,
        entityType: input.entityType,
      });
    }
  },

  async list(query: PaginationQuery, filter: AuditLogFilter): Promise<PaginatedResult<AuditLogDto>> {
    const result = await auditLogRepository.list(query, filter);
    return { ...result, items: result.items.map(toDto) };
  },

  async exportCsv(filter: AuditLogFilter): Promise<string> {
    const entries = await auditLogRepository.listAllForExport(filter, EXPORT_ROW_LIMIT);
    const headers = ["Timestamp", "User", "Email", "Action", "Entity Type", "Entity ID", "Old Value", "New Value", "IP Address", "User Agent"];
    const rows = entries.map((e) => [
      e.createdAt.toISOString(),
      e.userName ?? "",
      e.userEmail ?? "",
      e.action,
      e.entityType,
      e.entityId ?? "",
      e.oldValue ?? "",
      e.newValue ?? "",
      e.ipAddress ?? "",
      e.userAgent ?? "",
    ]);
    return toCsv(headers, rows);
  },
};

/** `req.user` is already resolved by `authenticate` with a display name and email on it (see `middleware/auth.middleware.ts`) — this just shapes it into the actor triple every `auditLogService.record()` call needs. `null` for an unauthenticated request (a failed login). */
export function auditActorFrom(req: Request): AuditActor | null {
  if (!req.user) return null;
  return { id: req.user.id, name: `${req.user.firstName} ${req.user.lastName}`, email: req.user.email };
}

export function auditContextFrom(req: Request): AuditContext {
  return { ipAddress: req.ip ?? null, userAgent: req.get("user-agent") ?? null };
}
