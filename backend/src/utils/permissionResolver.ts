import { AppDataSource } from "../database/data-source";
import { RolePermission } from "../entities/master/RolePermission";

/**
 * Deny-by-default: a role with no explicit grants resolves to an empty
 * set, so a new module's permissions are inaccessible until someone
 * deliberately assigns them to a role — never accidentally-open (dev
 * standards §"Permissions/RBAC").
 */
export async function resolvePermissionsForRole(roleId: string): Promise<Set<string>> {
  const rows = await AppDataSource.getRepository(RolePermission).find({
    where: { role: { id: roleId } },
    relations: { permission: true },
  });
  return new Set(rows.map((row) => row.permission.name));
}
