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
  CUSTOMER_DELETE: "CUSTOMER_DELETE",

  // Customer-side users (Customer Administrator / Customer User), which
  // live in that customer's tenant store — distinct from the vendor-side
  // USER_* permissions above, which gate the master-store `users` table.
  CUSTOMER_USER_VIEW: "CUSTOMER_USER_VIEW",
  CUSTOMER_USER_CREATE: "CUSTOMER_USER_CREATE",
  CUSTOMER_USER_UPDATE: "CUSTOMER_USER_UPDATE",
  CUSTOMER_USER_DELETE: "CUSTOMER_USER_DELETE",

  APPLICATION_VIEW: "APPLICATION_VIEW",
  APPLICATION_CREATE: "APPLICATION_CREATE",
  APPLICATION_UPDATE: "APPLICATION_UPDATE",
  // Not in the PRD §9 example list (which only names VIEW/CREATE/UPDATE),
  // added for the same reason CUSTOMER_DELETE was: Application Management
  // (§26.4)'s own function list is Create/Edit/Activate/Deactivate/Manage
  // Modules — no delete — but the module template's DELETE route (dev
  // standards) still needs a permission to gate it, kept separate from
  // UPDATE like every other resource in this codebase.
  APPLICATION_DELETE: "APPLICATION_DELETE",

  // One permission set for all five PRD §26.5 "Configuration" reference
  // tables (Ticket Types, Categories, Priorities, Severities, Statuses) —
  // the PRD groups them under one admin screen, not five, so they share
  // one gate rather than getting their own TICKET_TYPE_*/CATEGORY_*/...
  // permission per table. See src/modules/config/referenceData.ts.
  CONFIG_VIEW: "CONFIG_VIEW",
  CONFIG_CREATE: "CONFIG_CREATE",
  CONFIG_UPDATE: "CONFIG_UPDATE",
  CONFIG_DELETE: "CONFIG_DELETE",

  TICKET_VIEW: "TICKET_VIEW",
  TICKET_CREATE: "TICKET_CREATE",
  TICKET_UPDATE: "TICKET_UPDATE",
  TICKET_ASSIGN: "TICKET_ASSIGN",
  TICKET_REASSIGN: "TICKET_REASSIGN",
  TICKET_RESOLVE: "TICKET_RESOLVE",
  TICKET_CLOSE: "TICKET_CLOSE",
  TICKET_REOPEN: "TICKET_REOPEN",
  // Phase 3 (PRD §24)
  WORKFLOW_VIEW: "WORKFLOW_VIEW",
  WORKFLOW_CREATE: "WORKFLOW_CREATE",
  WORKFLOW_UPDATE: "WORKFLOW_UPDATE",
  WORKFLOW_DELETE_DRAFT: "WORKFLOW_DELETE_DRAFT",
  WORKFLOW_VALIDATE: "WORKFLOW_VALIDATE",
  WORKFLOW_PUBLISH: "WORKFLOW_PUBLISH",
  WORKFLOW_ACTIVATE: "WORKFLOW_ACTIVATE",
  WORKFLOW_DEACTIVATE: "WORKFLOW_DEACTIVATE",
  WORKFLOW_ARCHIVE: "WORKFLOW_ARCHIVE",
  WORKFLOW_EXECUTION_VIEW: "WORKFLOW_EXECUTION_VIEW",
  WORKFLOW_OVERRIDE: "WORKFLOW_OVERRIDE",
  APPROVAL_VIEW: "APPROVAL_VIEW",
  APPROVAL_DECIDE: "APPROVAL_DECIDE",
  APPROVAL_DELEGATE: "APPROVAL_DELEGATE",
  BUSINESS_RULE_VIEW: "BUSINESS_RULE_VIEW",
  BUSINESS_RULE_CREATE: "BUSINESS_RULE_CREATE",
  BUSINESS_RULE_UPDATE: "BUSINESS_RULE_UPDATE",
  BUSINESS_RULE_ACTIVATE: "BUSINESS_RULE_ACTIVATE",
  BUSINESS_RULE_DEACTIVATE: "BUSINESS_RULE_DEACTIVATE",
  FORM_VIEW: "FORM_VIEW",
  FORM_CREATE: "FORM_CREATE",
  FORM_UPDATE: "FORM_UPDATE",
  FORM_PUBLISH: "FORM_PUBLISH",
  TICKET_LINK_MANAGE: "TICKET_LINK_MANAGE",
  PRIORITY_MATRIX_MANAGE: "PRIORITY_MATRIX_MANAGE",
  PRIORITY_OVERRIDE: "PRIORITY_OVERRIDE",

  COMMENT_CREATE: "COMMENT_CREATE",
  INTERNAL_NOTE_CREATE: "INTERNAL_NOTE_CREATE",
  // Round-2 gap-fix (Tier 1 #2 "Comment edit/delete") — vendor-side only;
  // a TenantUser has no permission table (see TenantUser.ts's Sprint 5
  // note), so the customer-portal side of this same feature is gated by
  // plain authorship (a customer may only edit/delete their own comment),
  // not by a permission code. Author-restricted on the vendor side too
  // (tickets.service.ts's `updateComment`/`deleteComment`) — these gate
  // *whether the route exists for this role at all*, not "any comment on
  // any ticket."
  COMMENT_UPDATE: "COMMENT_UPDATE",
  COMMENT_DELETE: "COMMENT_DELETE",

  ATTACHMENT_UPLOAD: "ATTACHMENT_UPLOAD",
  ATTACHMENT_DELETE: "ATTACHMENT_DELETE",

  REPORT_VIEW: "REPORT_VIEW",
  REPORT_EXPORT: "REPORT_EXPORT",

  // PRD §33's cross-cutting audit trail (Sprint 9) — kept independent of
  // REPORT_VIEW/ADMIN_ACCESS rather than reusing either: it's neither a
  // report (it's a compliance record, not a metric) nor limited to
  // ADMIN_ACCESS's exact holder set (only Super Administrator by default,
  // per ROLE_SEEDS below, but a real deployment may reasonably want to
  // hand a compliance/security role read-only audit access without also
  // handing it every other ADMIN_ACCESS-gated screen).
  AUDIT_VIEW: "AUDIT_VIEW",

  // PRD gap-fix (§31 "Configurable templates", §36's `email_templates`
  // entity) — see claude/ProzentCare_PRD_Gap_Analysis.md gap #5. Kept
  // independent of CONFIG_*/ADMIN_ACCESS, matching this codebase's existing
  // "each resource gets its own granular permission" convention rather than
  // folding a sixth table into the CONFIG_* set (email templates aren't a
  // ticket-taxonomy reference table the way Ticket Types/Categories/
  // Priorities/Severities/Statuses are).
  EMAIL_TEMPLATE_VIEW: "EMAIL_TEMPLATE_VIEW",
  EMAIL_TEMPLATE_UPDATE: "EMAIL_TEMPLATE_UPDATE",

  ADMIN_ACCESS: "ADMIN_ACCESS",

  // Role & Permission Management screen (gap-fix: prior to this, roles.routes.ts
  // was read-only — list roles, list permissions, nothing to actually change
  // one; the only way to grant a newly-added permission to an existing role
  // was a direct database edit). Kept independent of ADMIN_ACCESS/USER_*:
  // granting "view users" or "access admin screens" is not the same trust
  // level as granting "rewrite what any role is allowed to do," so this gets
  // its own granular set rather than riding on either.
  ROLE_VIEW: "ROLE_VIEW",
  ROLE_CREATE: "ROLE_CREATE",
  ROLE_UPDATE: "ROLE_UPDATE",
  ROLE_DELETE: "ROLE_DELETE",

  // --- Phase 2: SLA Management & Escalation (development plan §1.6, Sprint 19) ---
  SLA_VIEW: "SLA_VIEW",
  SLA_CREATE: "SLA_CREATE",
  SLA_UPDATE: "SLA_UPDATE",
  SLA_DELETE: "SLA_DELETE",
  SLA_ACTIVATE: "SLA_ACTIVATE",
  SLA_DEACTIVATE: "SLA_DEACTIVATE",

  CALENDAR_VIEW: "CALENDAR_VIEW",
  CALENDAR_CREATE: "CALENDAR_CREATE",
  CALENDAR_UPDATE: "CALENDAR_UPDATE",
  CALENDAR_DELETE: "CALENDAR_DELETE",

  ESCALATION_VIEW: "ESCALATION_VIEW",
  ESCALATION_CREATE: "ESCALATION_CREATE",
  ESCALATION_UPDATE: "ESCALATION_UPDATE",
  ESCALATION_DELETE: "ESCALATION_DELETE",
  // Not used until Sprint 25's automatic-escalation evaluator exists —
  // seeded now, alongside the rest of this permission set, per this
  // codebase's "ship the permission with the schema it will need" rule
  // (see EscalationRule.ts's doc comment).
  ESCALATION_EXECUTE: "ESCALATION_EXECUTE",

  // Deliberately three, not four, in the development plan's own §1.6 list
  // (no SUPPORT_LEVEL_DELETE — L1/L2/L3 are meant to be renamed/deactivated,
  // not deleted). SUPPORT_LEVEL_DELETE is added anyway, purely so
  // `modules/config/referenceData.ts`'s generic factory — which every
  // reference-data module including this one is built on — has a fourth,
  // distinct permission to require on its DELETE route; nothing in the
  // seed grants below actually hands any role this permission, and the
  // route stays reachable only to an admin who explicitly wires it up.
  SUPPORT_LEVEL_VIEW: "SUPPORT_LEVEL_VIEW",
  SUPPORT_LEVEL_CREATE: "SUPPORT_LEVEL_CREATE",
  SUPPORT_LEVEL_UPDATE: "SUPPORT_LEVEL_UPDATE",
  SUPPORT_LEVEL_DELETE: "SUPPORT_LEVEL_DELETE",

  SUPPORT_GROUP_VIEW: "SUPPORT_GROUP_VIEW",
  SUPPORT_GROUP_CREATE: "SUPPORT_GROUP_CREATE",
  SUPPORT_GROUP_UPDATE: "SUPPORT_GROUP_UPDATE",
  SUPPORT_GROUP_DELETE: "SUPPORT_GROUP_DELETE",

  // Not used until Sprint 26/27's dashboards/reports exist — seeded now
  // for the same "ship the permission with its schema" reason as
  // ESCALATION_EXECUTE above.
  SLA_REPORT_VIEW: "SLA_REPORT_VIEW",
  SLA_DASHBOARD_VIEW: "SLA_DASHBOARD_VIEW",
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
