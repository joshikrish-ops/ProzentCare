import "dotenv/config";
import { AppDataSource } from "../database/data-source";
import { Role } from "../entities/master/Role";
import { Permission } from "../entities/master/Permission";
import { RolePermission } from "../entities/master/RolePermission";
import { logger } from "../config/logger";

/**
 * One-off repair script, not part of the normal seed flow.
 *
 * `seedRolesAndPermissions()` only assigns a role's default permission set
 * at the moment the role row is first created (see the comment in
 * `seedRolesAndPermissions.ts`) — this is deliberate for every role except
 * Super Administrator, so that re-running the seed never re-grants a
 * permission an admin has since revoked from Support Manager/Support
 * Engineer/etc. But it has a real consequence for any environment that's
 * been running since before a later sprint added new `PERMISSIONS` constants
 * (CUSTOMER_USER_VIEW, the CONFIG_ group, the TICKET_ group, and more were
 * all added after Sprint 2): the new permission rows get seeded in fine (permissions are
 * tombstone-tracked individually), but an already-existing Super
 * Administrator role never gets those new rows linked into
 * `role_permissions`, because role-permission assignment is skip-if-exists
 * at the role level, not the permission level. The role silently falls
 * behind every permission added after it was first created.
 *
 * Unlike every other seeded role, "Super Administrator = every known
 * permission" is definitional (see ROLE_SEEDS in
 * seedRolesAndPermissions.ts: `permissions: PERMISSION_SEEDS.map((p) =>
 * p.name)`), so re-syncing it to "all permissions" is never clobbering an
 * admin's deliberate customization the way it would be for any other role.
 * This script is safe to run any time an existing environment's Super
 * Administrator is missing something added by a later sprint — it only
 * INSERTs missing (role, permission) pairs, never removes anything, and
 * never touches any other role.
 *
 * Usage: npx ts-node --transpile-only src/scripts/syncSuperAdminPermissions.ts
 */
async function main(): Promise<void> {
  await AppDataSource.initialize();

  const roleRepo = AppDataSource.getRepository(Role);
  const permissionRepo = AppDataSource.getRepository(Permission);
  const rolePermissionRepo = AppDataSource.getRepository(RolePermission);

  const role = await roleRepo.findOne({ where: { name: "Super Administrator" } });
  if (!role) {
    logger.error('No "Super Administrator" role found — run `npm run seed` first.');
    process.exit(1);
  }

  const allPermissions = await permissionRepo.find();
  const existing = await rolePermissionRepo.find({ where: { role: { id: role.id } }, relations: ["permission"] });
  const existingIds = new Set(existing.map((rp) => rp.permission.id));

  const missing = allPermissions.filter((p) => !existingIds.has(p.id));

  if (missing.length === 0) {
    logger.info("Super Administrator already has every known permission — nothing to do.");
  } else {
    await rolePermissionRepo.save(missing.map((permission) => rolePermissionRepo.create({ role, permission })));
    logger.info(`Granted ${missing.length} missing permission(s) to Super Administrator`, {
      granted: missing.map((p) => p.name),
    });
  }

  await AppDataSource.destroy();
}

main().catch((err) => {
  logger.error("Failed to sync Super Administrator permissions", { error: err instanceof Error ? err.message : err });
  process.exit(1);
});
