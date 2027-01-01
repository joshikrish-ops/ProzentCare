import { auditLogService } from "../audit/auditLog.service";
import { AuditAction } from "../audit/auditLog.types";

/** SLA state changes come from ticket activity and the worker, so they carry no signed-in actor. */
export function auditSla(action: AuditAction, ticketId: string, detail: Record<string, unknown> = {}): Promise<void> {
  return auditLogService.record({ actor: null, action, entityType: "Ticket", entityId: ticketId, newValue: detail });
}
