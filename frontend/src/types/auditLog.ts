/** Mirrors backend/src/modules/audit/auditLog.types.ts's `AuditLogDto` — PRD §33's cross-cutting audit trail. */
export interface AuditLogDto {
  id: string;
  userId: string | null;
  userName: string | null;
  userEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  oldValue: string | null;
  newValue: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface AuditLogFilter {
  userId?: string;
  action?: string;
  entityType?: string;
  createdFrom?: string;
  createdTo?: string;
}
