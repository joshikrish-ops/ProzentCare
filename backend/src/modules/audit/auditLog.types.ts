/**
 * PRD §33's cross-cutting audit trail — Sprint 9. See
 * `entities/master/AuditLog.ts`'s doc comment for exactly which events
 * land here (Login/Logout/User changes/Configuration changes) versus the
 * tenant-scoped `audit_logs` table Sprint 6 already covers.
 */
export const AUDIT_ACTIONS = {
  LOGIN: "LOGIN",
  LOGIN_FAILED: "LOGIN_FAILED",
  LOGOUT: "LOGOUT",

  USER_CREATED: "USER_CREATED",
  USER_UPDATED: "USER_UPDATED",
  USER_STATUS_CHANGED: "USER_STATUS_CHANGED",
  USER_DELETED: "USER_DELETED",
  /** Round-2 gap-fix (§26.3 "Reset Password") — an admin forcing a password-reset email for another (already-active) user, distinct from that user's own self-service change-password (which isn't audited here at all, same reasoning as why login itself only audits vendor `User`). */
  USER_PASSWORD_RESET_BY_ADMIN: "USER_PASSWORD_RESET_BY_ADMIN",

  CONFIG_CREATED: "CONFIG_CREATED",
  CONFIG_UPDATED: "CONFIG_UPDATED",
  CONFIG_DELETED: "CONFIG_DELETED",

  /** PRD gap-fix (§31/§36 "Configurable templates") — see `modules/emailTemplates/`. */
  EMAIL_TEMPLATE_UPDATED: "EMAIL_TEMPLATE_UPDATED",
  EMAIL_TEMPLATE_RESET: "EMAIL_TEMPLATE_RESET",

  /** Role & Permission Management gap-fix — see `modules/roles/`. A role's permission grants are audited as their own action (`ROLE_PERMISSIONS_UPDATED`), distinct from renaming it (`ROLE_UPDATED`), since the two are gated by the same `ROLE_UPDATE` permission but are very different kinds of change to have on record. */
  ROLE_CREATED: "ROLE_CREATED",
  ROLE_UPDATED: "ROLE_UPDATED",
  ROLE_PERMISSIONS_UPDATED: "ROLE_PERMISSIONS_UPDATED",
  ROLE_DELETED: "ROLE_DELETED",

  /** Phase 2 — see `modules/sla/`. `SUPPORT_LEVEL_*` reuses `CONFIG_*` above (it's a `referenceData.ts` factory instantiation, same as Priorities/Severities). */
  SLA_ASSIGNED: "SLA_ASSIGNED",
  SLA_STARTED: "SLA_STARTED",
  SLA_PAUSED: "SLA_PAUSED",
  SLA_RESUMED: "SLA_RESUMED",
  SLA_WARNING: "SLA_WARNING",
  SLA_BREACHED: "SLA_BREACHED",
  SLA_COMPLETED: "SLA_COMPLETED",

  SLA_POLICY_CREATED: "SLA_POLICY_CREATED",
  SLA_POLICY_UPDATED: "SLA_POLICY_UPDATED",
  SLA_POLICY_ACTIVATED: "SLA_POLICY_ACTIVATED",
  SLA_POLICY_DEACTIVATED: "SLA_POLICY_DEACTIVATED",
  SLA_POLICY_DELETED: "SLA_POLICY_DELETED",
  SLA_POLICY_VERSION_CREATED: "SLA_POLICY_VERSION_CREATED",

  SUPPORT_GROUP_CREATED: "SUPPORT_GROUP_CREATED",
  SUPPORT_GROUP_UPDATED: "SUPPORT_GROUP_UPDATED",
  SUPPORT_GROUP_DELETED: "SUPPORT_GROUP_DELETED",
  SUPPORT_GROUP_MEMBER_ADDED: "SUPPORT_GROUP_MEMBER_ADDED",
  SUPPORT_GROUP_MEMBER_REMOVED: "SUPPORT_GROUP_MEMBER_REMOVED",

  ESCALATION_RULE_CREATED: "ESCALATION_RULE_CREATED",
  ESCALATION_RULE_UPDATED: "ESCALATION_RULE_UPDATED",
  ESCALATION_RULE_DELETED: "ESCALATION_RULE_DELETED",

  /** Sprint 20 — see `modules/business-calendars/`. Hours/holiday changes are their own actions, distinct from `BUSINESS_CALENDAR_UPDATED` (name/timezone/status), for the same "different kind of change" reasoning as `ROLE_PERMISSIONS_UPDATED` above. */
  BUSINESS_CALENDAR_CREATED: "BUSINESS_CALENDAR_CREATED",
  BUSINESS_CALENDAR_UPDATED: "BUSINESS_CALENDAR_UPDATED",
  BUSINESS_CALENDAR_DELETED: "BUSINESS_CALENDAR_DELETED",
  BUSINESS_CALENDAR_HOURS_UPDATED: "BUSINESS_CALENDAR_HOURS_UPDATED",
  BUSINESS_CALENDAR_HOLIDAY_ADDED: "BUSINESS_CALENDAR_HOLIDAY_ADDED",
  BUSINESS_CALENDAR_HOLIDAY_REMOVED: "BUSINESS_CALENDAR_HOLIDAY_REMOVED",
  WORKFLOW_CREATED: "WORKFLOW_CREATED",
  WORKFLOW_UPDATED: "WORKFLOW_UPDATED",
  WORKFLOW_DRAFT_CREATED: "WORKFLOW_DRAFT_CREATED",
  WORKFLOW_DRAFT_SAVED: "WORKFLOW_DRAFT_SAVED",
  WORKFLOW_DRAFT_DELETED: "WORKFLOW_DRAFT_DELETED",
  WORKFLOW_PUBLISHED: "WORKFLOW_PUBLISHED",
  WORKFLOW_ACTIVE: "WORKFLOW_ACTIVE",
  WORKFLOW_INACTIVE: "WORKFLOW_INACTIVE",
  WORKFLOW_ARCHIVED: "WORKFLOW_ARCHIVED",
  AUTO_CLOSE_CHANGED: "AUTO_CLOSE_CHANGED",
  PHASE3_CONFIG_CHANGED: "PHASE3_CONFIG_CHANGED",
  APPROVAL_REQUESTED: "APPROVAL_REQUESTED",
  APPROVAL_DECIDED: "APPROVAL_DECIDED",
  APPROVAL_DELEGATED: "APPROVAL_DELEGATED",
  APPROVAL_CANCELLED: "APPROVAL_CANCELLED",
  TICKET_LINKED: "TICKET_LINKED",
  TICKET_UNLINKED: "TICKET_UNLINKED",
  BUSINESS_RULE_APPLIED: "BUSINESS_RULE_APPLIED",
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];

export interface AuditActor {
  id: string;
  name: string;
  email: string | null;
}

export interface AuditContext {
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface RecordAuditLogInput {
  /** `null` for an action with no resolved user — e.g. a failed login against an unknown email. */
  actor: AuditActor | null;
  action: AuditAction;
  entityType: string;
  entityId?: string | null;
  oldValue?: unknown;
  newValue?: unknown;
  context?: AuditContext;
}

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
  createdAt: Date;
}

export interface AuditLogFilter {
  userId?: string;
  action?: string;
  entityType?: string;
  createdFrom?: Date;
  createdTo?: Date;
}
