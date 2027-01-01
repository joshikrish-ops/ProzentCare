import { AppDataSource } from "../database/data-source";
import { Role } from "../entities/master/Role";
import { Permission } from "../entities/master/Permission";
import { RolePermission } from "../entities/master/RolePermission";
import { SeedTombstone } from "../entities/master/SeedTombstone";
import { PERMISSIONS, PermissionCode } from "../constants/permissions";
import { seedIfNotTombstoned } from "../utils/seed";
import { logger } from "../config/logger";

interface PermissionSeed {
  name: PermissionCode;
  module: string;
  action: string;
  description: string;
}

const PERMISSION_SEEDS: PermissionSeed[] = [
  { name: PERMISSIONS.USER_VIEW, module: "user", action: "view", description: "View users" },
  { name: PERMISSIONS.USER_CREATE, module: "user", action: "create", description: "Create users" },
  { name: PERMISSIONS.USER_UPDATE, module: "user", action: "update", description: "Update users" },
  { name: PERMISSIONS.USER_DELETE, module: "user", action: "delete", description: "Delete users" },

  { name: PERMISSIONS.CUSTOMER_VIEW, module: "customer", action: "view", description: "View customers" },
  { name: PERMISSIONS.CUSTOMER_CREATE, module: "customer", action: "create", description: "Create customers" },
  { name: PERMISSIONS.CUSTOMER_UPDATE, module: "customer", action: "update", description: "Update customers" },
  { name: PERMISSIONS.CUSTOMER_DELETE, module: "customer", action: "delete", description: "Delete customers" },

  {
    name: PERMISSIONS.CUSTOMER_USER_VIEW,
    module: "customer-user",
    action: "view",
    description: "View a customer's own users",
  },
  {
    name: PERMISSIONS.CUSTOMER_USER_CREATE,
    module: "customer-user",
    action: "create",
    description: "Create a customer's own users",
  },
  {
    name: PERMISSIONS.CUSTOMER_USER_UPDATE,
    module: "customer-user",
    action: "update",
    description: "Update a customer's own users",
  },
  {
    name: PERMISSIONS.CUSTOMER_USER_DELETE,
    module: "customer-user",
    action: "delete",
    description: "Delete a customer's own users",
  },

  { name: PERMISSIONS.APPLICATION_VIEW, module: "application", action: "view", description: "View applications" },
  { name: PERMISSIONS.APPLICATION_CREATE, module: "application", action: "create", description: "Create applications" },
  { name: PERMISSIONS.APPLICATION_UPDATE, module: "application", action: "update", description: "Update applications" },
  { name: PERMISSIONS.APPLICATION_DELETE, module: "application", action: "delete", description: "Delete applications" },

  {
    name: PERMISSIONS.CONFIG_VIEW,
    module: "config",
    action: "view",
    description: "View ticket types, categories, priorities, severities and statuses",
  },
  {
    name: PERMISSIONS.CONFIG_CREATE,
    module: "config",
    action: "create",
    description: "Create ticket types, categories, priorities, severities and statuses",
  },
  {
    name: PERMISSIONS.CONFIG_UPDATE,
    module: "config",
    action: "update",
    description: "Update ticket types, categories, priorities, severities and statuses",
  },
  {
    name: PERMISSIONS.CONFIG_DELETE,
    module: "config",
    action: "delete",
    description: "Delete ticket types, categories, priorities, severities and statuses",
  },

  { name: PERMISSIONS.TICKET_VIEW, module: "ticket", action: "view", description: "View tickets" },
  { name: PERMISSIONS.TICKET_CREATE, module: "ticket", action: "create", description: "Create tickets" },
  { name: PERMISSIONS.TICKET_UPDATE, module: "ticket", action: "update", description: "Update tickets" },
  { name: PERMISSIONS.TICKET_ASSIGN, module: "ticket", action: "assign", description: "Assign tickets" },
  { name: PERMISSIONS.TICKET_REASSIGN, module: "ticket", action: "reassign", description: "Reassign tickets" },
  { name: PERMISSIONS.TICKET_RESOLVE, module: "ticket", action: "resolve", description: "Resolve tickets" },
  { name: PERMISSIONS.TICKET_CLOSE, module: "ticket", action: "close", description: "Close tickets" },
  { name: PERMISSIONS.TICKET_REOPEN, module: "ticket", action: "reopen", description: "Reopen tickets" },

  { name: PERMISSIONS.COMMENT_CREATE, module: "comment", action: "create", description: "Add public comments" },
  { name: PERMISSIONS.INTERNAL_NOTE_CREATE, module: "comment", action: "internal-create", description: "Add internal notes" },
  { name: PERMISSIONS.COMMENT_UPDATE, module: "comment", action: "update", description: "Edit a comment or internal note you authored" },
  { name: PERMISSIONS.COMMENT_DELETE, module: "comment", action: "delete", description: "Delete a comment or internal note you authored" },

  { name: PERMISSIONS.ATTACHMENT_UPLOAD, module: "attachment", action: "upload", description: "Upload attachments" },
  { name: PERMISSIONS.ATTACHMENT_DELETE, module: "attachment", action: "delete", description: "Delete attachments" },

  { name: PERMISSIONS.REPORT_VIEW, module: "report", action: "view", description: "View reports" },
  { name: PERMISSIONS.REPORT_EXPORT, module: "report", action: "export", description: "Export reports" },

  { name: PERMISSIONS.AUDIT_VIEW, module: "audit", action: "view", description: "View the platform audit log" },

  {
    name: PERMISSIONS.EMAIL_TEMPLATE_VIEW,
    module: "email-template",
    action: "view",
    description: "View configurable email templates",
  },
  {
    name: PERMISSIONS.EMAIL_TEMPLATE_UPDATE,
    module: "email-template",
    action: "update",
    description: "Edit and reset configurable email templates",
  },

  { name: PERMISSIONS.ADMIN_ACCESS, module: "admin", action: "access", description: "Access administration screens" },

  { name: PERMISSIONS.ROLE_VIEW, module: "role", action: "view", description: "View roles and their permissions" },
  { name: PERMISSIONS.ROLE_CREATE, module: "role", action: "create", description: "Create custom roles" },
  { name: PERMISSIONS.ROLE_UPDATE, module: "role", action: "update", description: "Rename roles and edit their granted permissions" },
  { name: PERMISSIONS.ROLE_DELETE, module: "role", action: "delete", description: "Delete custom roles" },

  // --- Phase 2: SLA Management & Escalation (development plan §1.6, Sprint 19) ---
  { name: PERMISSIONS.SLA_VIEW, module: "sla", action: "view", description: "View SLA policies" },
  { name: PERMISSIONS.SLA_CREATE, module: "sla", action: "create", description: "Create SLA policies" },
  { name: PERMISSIONS.SLA_UPDATE, module: "sla", action: "update", description: "Update SLA policies and their versions/rules" },
  { name: PERMISSIONS.SLA_DELETE, module: "sla", action: "delete", description: "Delete SLA policies" },
  { name: PERMISSIONS.SLA_ACTIVATE, module: "sla", action: "activate", description: "Activate an SLA policy" },
  { name: PERMISSIONS.SLA_DEACTIVATE, module: "sla", action: "deactivate", description: "Deactivate an SLA policy" },

  { name: PERMISSIONS.CALENDAR_VIEW, module: "calendar", action: "view", description: "View business calendars" },
  { name: PERMISSIONS.CALENDAR_CREATE, module: "calendar", action: "create", description: "Create business calendars" },
  { name: PERMISSIONS.CALENDAR_UPDATE, module: "calendar", action: "update", description: "Update business calendars, hours and holidays" },
  { name: PERMISSIONS.CALENDAR_DELETE, module: "calendar", action: "delete", description: "Delete business calendars" },

  { name: PERMISSIONS.ESCALATION_VIEW, module: "escalation", action: "view", description: "View escalation rules" },
  { name: PERMISSIONS.ESCALATION_CREATE, module: "escalation", action: "create", description: "Create escalation rules" },
  { name: PERMISSIONS.ESCALATION_UPDATE, module: "escalation", action: "update", description: "Update escalation rules" },
  { name: PERMISSIONS.ESCALATION_DELETE, module: "escalation", action: "delete", description: "Delete escalation rules" },
  { name: PERMISSIONS.ESCALATION_EXECUTE, module: "escalation", action: "execute", description: "Manually trigger or acknowledge a ticket escalation" },

  { name: PERMISSIONS.SUPPORT_LEVEL_VIEW, module: "support-level", action: "view", description: "View support levels (L1/L2/L3)" },
  { name: PERMISSIONS.SUPPORT_LEVEL_CREATE, module: "support-level", action: "create", description: "Create support levels" },
  { name: PERMISSIONS.SUPPORT_LEVEL_UPDATE, module: "support-level", action: "update", description: "Update support levels" },
  { name: PERMISSIONS.SUPPORT_LEVEL_DELETE, module: "support-level", action: "delete", description: "Delete support levels" },

  { name: PERMISSIONS.SUPPORT_GROUP_VIEW, module: "support-group", action: "view", description: "View support groups and their members" },
  { name: PERMISSIONS.SUPPORT_GROUP_CREATE, module: "support-group", action: "create", description: "Create support groups" },
  { name: PERMISSIONS.SUPPORT_GROUP_UPDATE, module: "support-group", action: "update", description: "Update support groups and manage their members" },
  { name: PERMISSIONS.SUPPORT_GROUP_DELETE, module: "support-group", action: "delete", description: "Delete support groups" },

  { name: PERMISSIONS.SLA_REPORT_VIEW, module: "sla", action: "report-view", description: "View SLA compliance reports" },
  { name: PERMISSIONS.SLA_DASHBOARD_VIEW, module: "sla", action: "dashboard-view", description: "View the SLA dashboard" },
];

/** Role & Permission Management gap-fix — the six roles this file seeds by default, kept in one place so both the create path and the reconciliation loop below reference the same literal list. */
const SYSTEM_ROLE_NAMES = [
  "Super Administrator",
  "Customer Administrator",
  "Customer User",
  "Support Manager",
  "Support Engineer",
  "Read-Only User",
];

/** Approximates the PRD §4 role/permission matrix. Adjustable by an admin after seeding — see note in seedRoles(). */
const ROLE_SEEDS: { name: string; description: string; permissions: PermissionCode[]; grantAllPermissions?: boolean }[] = [
  {
    name: "Super Administrator",
    description: "Full system access",
    permissions: PERMISSION_SEEDS.map((p) => p.name),
    // Reconciled on EVERY seed run, not just at role-creation time — see
    // the loop below. This is a narrow, deliberate exception to "default
    // permission assignments are only ever applied at role-creation time":
    // Super Administrator's own definition above is *already* "every
    // permission that exists," so reconciling it isn't guessing at what an
    // admin might have wanted, it's honoring an invariant this file already
    // declares. Added specifically so a brand-new permission (like this
    // gap-fix's EMAIL_TEMPLATE_VIEW/UPDATE) reaches an already-seeded
    // installation's Super Administrator without a manual grant — see
    // claude/ProzentCare_PRD_Gap_Analysis.md gap #5 and the dev-standards
    // "process mistakes" lesson on shipping a permission without its
    // retrofit path.
    grantAllPermissions: true,
  },
  {
    name: "Customer Administrator",
    description: "Manages users belonging to their organization and views customer tickets",
    permissions: [
      PERMISSIONS.CUSTOMER_VIEW,
      // Their own organization's users, in that customer's tenant store —
      // NOT the master-store USER_* permissions, which gate vendor-side
      // accounts a Customer Administrator has no business touching.
      PERMISSIONS.CUSTOMER_USER_VIEW,
      PERMISSIONS.CUSTOMER_USER_CREATE,
      PERMISSIONS.CUSTOMER_USER_UPDATE,
      PERMISSIONS.TICKET_VIEW,
      PERMISSIONS.TICKET_CREATE,
      PERMISSIONS.COMMENT_CREATE,
      PERMISSIONS.ATTACHMENT_UPLOAD,
      PERMISSIONS.REPORT_VIEW,
    ],
  },
  {
    name: "Customer User",
    description: "Creates and tracks tickets",
    permissions: [
      PERMISSIONS.TICKET_VIEW,
      PERMISSIONS.TICKET_CREATE,
      PERMISSIONS.COMMENT_CREATE,
      PERMISSIONS.ATTACHMENT_UPLOAD,
    ],
  },
  {
    name: "Support Manager",
    description: "Manages support queues, assignments and ticket processing",
    permissions: [
      PERMISSIONS.TICKET_VIEW,
      PERMISSIONS.TICKET_CREATE,
      PERMISSIONS.TICKET_UPDATE,
      PERMISSIONS.TICKET_ASSIGN,
      PERMISSIONS.TICKET_REASSIGN,
      PERMISSIONS.TICKET_RESOLVE,
      PERMISSIONS.TICKET_CLOSE,
      PERMISSIONS.TICKET_REOPEN,
      PERMISSIONS.COMMENT_CREATE,
      PERMISSIONS.INTERNAL_NOTE_CREATE,
      PERMISSIONS.COMMENT_UPDATE,
      PERMISSIONS.COMMENT_DELETE,
      PERMISSIONS.ATTACHMENT_UPLOAD,
      PERMISSIONS.ATTACHMENT_DELETE,
      PERMISSIONS.USER_VIEW,
      PERMISSIONS.CUSTOMER_VIEW,
      PERMISSIONS.CUSTOMER_USER_VIEW,
      PERMISSIONS.APPLICATION_VIEW,
      PERMISSIONS.CONFIG_VIEW,
      PERMISSIONS.REPORT_VIEW,
      PERMISSIONS.REPORT_EXPORT,
      // Phase 2 (development plan §1.6) — a Support Manager configures SLA
      // policies/calendars/escalation rules and support routing; VIEW-only
      // where the underlying resource has no Manager-level action yet
      // (calendars: full CRUD is Sprint 20's own module).
      PERMISSIONS.SLA_VIEW,
      PERMISSIONS.SLA_CREATE,
      PERMISSIONS.SLA_UPDATE,
      PERMISSIONS.SLA_ACTIVATE,
      PERMISSIONS.SLA_DEACTIVATE,
      PERMISSIONS.CALENDAR_VIEW,
      PERMISSIONS.CALENDAR_CREATE,
      PERMISSIONS.CALENDAR_UPDATE,
      PERMISSIONS.ESCALATION_VIEW,
      PERMISSIONS.ESCALATION_CREATE,
      PERMISSIONS.ESCALATION_UPDATE,
      PERMISSIONS.ESCALATION_EXECUTE,
      PERMISSIONS.SUPPORT_LEVEL_VIEW,
      PERMISSIONS.SUPPORT_LEVEL_CREATE,
      PERMISSIONS.SUPPORT_LEVEL_UPDATE,
      PERMISSIONS.SUPPORT_GROUP_VIEW,
      PERMISSIONS.SUPPORT_GROUP_CREATE,
      PERMISSIONS.SUPPORT_GROUP_UPDATE,
      PERMISSIONS.SUPPORT_GROUP_DELETE,
      PERMISSIONS.SLA_REPORT_VIEW,
      PERMISSIONS.SLA_DASHBOARD_VIEW,
    ],
  },
  {
    name: "Support Engineer",
    description: "Processes assigned tickets",
    // Round-3 gap-fix (finding #3, Sprint 18) — PRD §4's Role/Permission
    // Matrix grants Support Engineer ✓ for "Create Ticket" (the same row
    // Support Manager already had TICKET_CREATE for), but this role's own
    // seed list never included it — an independent bug from the missing
    // route itself. This only takes effect for a *newly created* Support
    // Engineer role (see the "default permissions are only applied at
    // role-creation time" rule below `ROLE_SEEDS`); an already-seeded
    // installation's existing Support Engineer role keeps whatever an admin
    // has configured, and picks this up by an admin granting TICKET_CREATE
    // through the Roles screen (built for exactly this "a newly added
    // permission needs a path onto an existing role" scenario).
    permissions: [
      PERMISSIONS.TICKET_VIEW,
      PERMISSIONS.TICKET_CREATE,
      PERMISSIONS.TICKET_UPDATE,
      PERMISSIONS.TICKET_RESOLVE,
      PERMISSIONS.TICKET_CLOSE,
      PERMISSIONS.TICKET_REOPEN,
      PERMISSIONS.COMMENT_CREATE,
      PERMISSIONS.INTERNAL_NOTE_CREATE,
      PERMISSIONS.COMMENT_UPDATE,
      PERMISSIONS.COMMENT_DELETE,
      PERMISSIONS.ATTACHMENT_UPLOAD,
      PERMISSIONS.REPORT_VIEW,
      // Phase 2 — an engineer works within the SLA/escalation setup a
      // Manager configures; view-only across the board, plus EXECUTE so
      // they can acknowledge an escalation landing on their own ticket
      // (Sprint 25).
      PERMISSIONS.SLA_VIEW,
      PERMISSIONS.CALENDAR_VIEW,
      PERMISSIONS.ESCALATION_VIEW,
      PERMISSIONS.ESCALATION_EXECUTE,
      PERMISSIONS.SUPPORT_LEVEL_VIEW,
      PERMISSIONS.SUPPORT_GROUP_VIEW,
      PERMISSIONS.SLA_DASHBOARD_VIEW,
    ],
  },
  {
    name: "Read-Only User",
    description: "Can view permitted tickets and dashboards without modification rights",
    permissions: [
      PERMISSIONS.TICKET_VIEW,
      PERMISSIONS.CUSTOMER_VIEW,
      PERMISSIONS.REPORT_VIEW,
      // Phase 2 — mirrors this role's existing "view everything, change
      // nothing" shape.
      PERMISSIONS.SLA_VIEW,
      PERMISSIONS.CALENDAR_VIEW,
      PERMISSIONS.ESCALATION_VIEW,
      PERMISSIONS.SUPPORT_LEVEL_VIEW,
      PERMISSIONS.SUPPORT_GROUP_VIEW,
      PERMISSIONS.SLA_REPORT_VIEW,
      PERMISSIONS.SLA_DASHBOARD_VIEW,
    ],
  },
];

export async function seedRolesAndPermissions(): Promise<void> {
  const permissionRepo = AppDataSource.getRepository(Permission);
  const roleRepo = AppDataSource.getRepository(Role);
  const rolePermissionRepo = AppDataSource.getRepository(RolePermission);
  const tombstoneRepo = AppDataSource.getRepository(SeedTombstone);

  for (const p of PERMISSION_SEEDS) {
    await seedIfNotTombstoned({
      tombstoneRepo,
      entityType: "permission",
      entityKey: p.name,
      exists: async () => (await permissionRepo.findOneBy({ name: p.name })) !== null,
      create: () => permissionRepo.save(permissionRepo.create(p)),
    });
  }
  logger.info("Permission seed complete");

  for (const r of ROLE_SEEDS) {
    const result = await seedIfNotTombstoned({
      tombstoneRepo,
      entityType: "role",
      entityKey: r.name,
      exists: async () => (await roleRepo.findOneBy({ name: r.name })) !== null,
      create: () => roleRepo.save(roleRepo.create({ name: r.name, description: r.description, isSystem: true })),
    });

    // Default permission assignments are only ever applied at role-creation
    // time. Once a role exists, its role_permissions rows are entirely
    // admin-owned — re-running this seed must never re-add a permission an
    // admin deliberately revoked from an existing role. This sidesteps
    // needing a tombstone per (role, permission) pair.
    if (result === "created") {
      const role = await roleRepo.findOneByOrFail({ name: r.name });
      const permissions = await permissionRepo.findBy(r.permissions.map((name) => ({ name })));
      await rolePermissionRepo.save(permissions.map((permission) => rolePermissionRepo.create({ role, permission })));
      logger.info(`Seeded default permissions for new role "${r.name}"`, { count: permissions.length });
    } else if (r.grantAllPermissions) {
      // Narrow exception to the rule above — see this role seed's own
      // `grantAllPermissions` doc comment. Grants only permissions this
      // role is missing; never touches a role that already has everything.
      const role = await roleRepo.findOneByOrFail({ name: r.name });
      const existing = await rolePermissionRepo.find({ where: { role: { id: role.id } }, relations: { permission: true } });
      const existingNames = new Set(existing.map((rp) => rp.permission.name));
      const missingNames = r.permissions.filter((name) => !existingNames.has(name));
      if (missingNames.length > 0) {
        const missingPermissions = await permissionRepo.findBy(missingNames.map((name) => ({ name })));
        await rolePermissionRepo.save(missingPermissions.map((permission) => rolePermissionRepo.create({ role, permission })));
        logger.info(`Backfilled newly added permissions onto existing role "${r.name}"`, { added: missingNames });
      }
    }
  }

  // Role & Permission Management gap-fix — `isSystem` is new metadata, not a
  // permission grant, so unlike the role_permissions reconciliation above it
  // is always safe to re-apply on every seed run: an admin has no legitimate
  // reason to want one of these six roles to stop being flagged as a system
  // role (roles.service.ts relies on this flag to block renaming/deleting
  // them, and to keep them findable-by-name for this very reconciliation
  // loop, so silently losing the flag would be a bug, not a preference).
  // This also backfills the flag onto rows this file created in a version
  // before `isSystem` existed, which the `result === "created"` branch above
  // never touches on a re-run.
  const systemRoles = await roleRepo.findBy(SYSTEM_ROLE_NAMES.map((name) => ({ name })));
  const unflagged = systemRoles.filter((role) => !role.isSystem);
  if (unflagged.length > 0) {
    await roleRepo.save(unflagged.map((role) => ({ ...role, isSystem: true })));
    logger.info("Flagged default roles as system roles", { roles: unflagged.map((r) => r.name) });
  }

  logger.info("Role seed complete");
}
