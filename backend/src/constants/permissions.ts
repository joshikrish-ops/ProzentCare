/**
 * PRD §9's example permission list, plus the module/action breakdown seeded
 * into the `permissions` table (src/seeds). This is a compile-time safety
 * net for `requirePermission()` call sites — it does NOT make the RBAC
 * model static; the actual source of truth is always the `permissions`
 * table (dev-standards: "Do not hardcode role permissions in React
 * components or Node.js controllers"). Adding a new permission means
 * adding it here (for typo-checked route code) AND to the seed list (for
 * it to actually exist and be assignable to a role) — the two are meant to
 * stay in lockstep, not to replace the DB as the authority.
 */
export const PERMISSIONS = {
  USER_VIEW: "USER_VIEW",
  USER_CREATE: "USER_CREATE",
  USER_UPDATE: "USER_UPDATE",
  USER_DELETE: "USER_DELETE",

  CUSTOMER_VIEW: "CUSTOMER_VIEW",
  CUSTOMER_CREATE: "CUSTOMER_CREATE",
  CUSTOMER_UPDATE: "CUSTOMER_UPDATE",

  APPLICATION_VIEW: "APPLICATION_VIEW",
  APPLICATION_CREATE: "APPLICATION_CREATE",
  APPLICATION_UPDATE: "APPLICATION_UPDATE",

  TICKET_VIEW: "TICKET_VIEW",
  TICKET_CREATE: "TICKET_CREATE",
  TICKET_UPDATE: "TICKET_UPDATE",
  TICKET_ASSIGN: "TICKET_ASSIGN",
  TICKET_REASSIGN: "TICKET_REASSIGN",
  TICKET_RESOLVE: "TICKET_RESOLVE",
  TICKET_CLOSE: "TICKET_CLOSE",
  TICKET_REOPEN: "TICKET_REOPEN",

  COMMENT_CREATE: "COMMENT_CREATE",
  INTERNAL_NOTE_CREATE: "INTERNAL_NOTE_CREATE",

  ATTACHMENT_UPLOAD: "ATTACHMENT_UPLOAD",
  ATTACHMENT_DELETE: "ATTACHMENT_DELETE",

  REPORT_VIEW: "REPORT_VIEW",
  REPORT_EXPORT: "REPORT_EXPORT",

  ADMIN_ACCESS: "ADMIN_ACCESS",
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
