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

  { name: PERMISSIONS.APPLICATION_VIEW, module: "application", action: "view", description: "View applications" },
  { name: PERMISSIONS.APPLICATION_CREATE, module: "application", action: "create", description: "Create applications" },
  { name: PERMISSIONS.APPLICATION_UPDATE, module: "application", action: "update", description: "Update applications" },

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

  { name: PERMISSIONS.ATTACHMENT_UPLOAD, module: "attachment", action: "upload", description: "Upload attachments" },
  { name: PERMISSIONS.ATTACHMENT_DELETE, module: "attachment", action: "delete", description: "Delete attachments" },

  { name: PERMISSIONS.REPORT_VIEW, module: "report", action: "view", description: "View reports" },
  { name: PERMISSIONS.REPORT_EXPORT, module: "report", action: "export", description: "Export reports" },

  { name: PERMISSIONS.ADMIN_ACCESS, module: "admin", action: "access", description: "Access administration screens" },
];

/** Approximates the PRD §4 role/permission matrix. Adjustable by an admin after seeding — see note in seedRoles(). */
const ROLE_SEEDS: { name: string; description: string; permissions: PermissionCode[] }[] = [
  {
    name: "Super Administrator",
    description: "Full system access",
    permissions: PERMISSION_SEEDS.map((p) => p.name),
  },
  {
    name: "Customer Administrator",
    description: "Manages users belonging to their organization and views customer tickets",
    permissions: [
      PERMISSIONS.CUSTOMER_VIEW,
      PERMISSIONS.USER_VIEW,
      PERMISSIONS.USER_CREATE,
      PERMISSIONS.USER_UPDATE,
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
      PERMISSIONS.ATTACHMENT_UPLOAD,
      PERMISSIONS.ATTACHMENT_DELETE,
      PERMISSIONS.USER_VIEW,
      PERMISSIONS.CUSTOMER_VIEW,
      PERMISSIONS.APPLICATION_VIEW,
      PERMISSIONS.REPORT_VIEW,
      PERMISSIONS.REPORT_EXPORT,
    ],
  },
  {
    name: "Support Engineer",
    description: "Processes assigned tickets",
    permissions: [
      PERMISSIONS.TICKET_VIEW,
      PERMISSIONS.TICKET_UPDATE,
      PERMISSIONS.TICKET_RESOLVE,
      PERMISSIONS.TICKET_CLOSE,
      PERMISSIONS.TICKET_REOPEN,
      PERMISSIONS.COMMENT_CREATE,
      PERMISSIONS.INTERNAL_NOTE_CREATE,
      PERMISSIONS.ATTACHMENT_UPLOAD,
      PERMISSIONS.REPORT_VIEW,
    ],
  },
  {
    name: "Read-Only User",
    description: "Can view permitted tickets and dashboards without modification rights",
    permissions: [PERMISSIONS.TICKET_VIEW, PERMISSIONS.CUSTOMER_VIEW, PERMISSIONS.REPORT_VIEW],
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
      create: () => roleRepo.save(roleRepo.create({ name: r.name, description: r.description })),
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
    }
  }
  logger.info("Role seed complete");
}
