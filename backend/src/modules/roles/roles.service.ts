import { AppError } from "../../utils/AppError";
import { rolesRepository } from "./roles.repository";
import { Role } from "../../entities/master/Role";
import { CreateRoleInput, PermissionDto, RoleDetailDto, RoleDto, UpdateRoleInput } from "./roles.types";

/** The one role whose permission set must never be edited through this screen — see `entities/master/Role.ts`'s doc comment on `isSystem` for why. */
const SUPER_ADMIN_ROLE_NAME = "Super Administrator";

function toDto(role: Role, permissionCounts: Map<string, number>, userCounts: Map<string, number>): RoleDto {
  return {
    id: role.id,
    name: role.name,
    description: role.description ?? null,
    status: role.status,
    isSystem: role.isSystem,
    permissionCount: permissionCounts.get(role.id) ?? 0,
    userCount: userCounts.get(role.id) ?? 0,
    createdAt: role.createdAt,
    updatedAt: role.updatedAt,
  };
}

function toPermissionDto(permission: { id: string; name: string; description?: string | null; module: string; action: string }): PermissionDto {
  return {
    id: permission.id,
    name: permission.name,
    description: permission.description ?? null,
    module: permission.module,
    action: permission.action,
  };
}

/**
 * Role & Permission Management gap-fix — this is the write side
 * `roles.routes.ts` never had: create/rename/delete a role, and grant or
 * revoke which permissions it carries. See `entities/master/Role.ts`'s
 * `isSystem` doc comment for the protection rules this service enforces
 * (blocks rename/delete on the six seeded roles; additionally locks
 * "Super Administrator"'s own permission set at "everything").
 */
export const rolesService = {
  async list(): Promise<RoleDto[]> {
    const [roles, permissionCounts, userCounts] = await Promise.all([
      rolesRepository.list(),
      rolesRepository.permissionCountsByRole(),
      rolesRepository.userCountsByRole(),
    ]);
    return roles.map((role) => toDto(role, permissionCounts, userCounts));
  },

  async listPermissions(): Promise<PermissionDto[]> {
    const permissions = await rolesRepository.listAllPermissions();
    return permissions.map(toPermissionDto);
  },

  async getById(id: string): Promise<RoleDetailDto> {
    const role = await rolesRepository.findById(id);
    if (!role) throw AppError.notFound("ROLE_NOT_FOUND", "Role not found");
    const [permissionCounts, userCounts, permissionIds] = await Promise.all([
      rolesRepository.permissionCountsByRole(),
      rolesRepository.userCountsByRole(),
      rolesRepository.permissionIdsForRole(id),
    ]);
    return { ...toDto(role, permissionCounts, userCounts), permissionIds };
  },

  async create(input: CreateRoleInput): Promise<RoleDetailDto> {
    const existing = await rolesRepository.findByName(input.name);
    if (existing) throw AppError.conflict("ROLE_NAME_EXISTS", "A role with this name already exists");

    const role = rolesRepository.repo().create({
      name: input.name,
      description: input.description ?? null,
      isSystem: false,
    });
    const saved = await rolesRepository.save(role);

    const permissionIds = input.permissionIds ?? [];
    if (permissionIds.length > 0) {
      await assertPermissionIdsExist(permissionIds);
      await rolesRepository.replacePermissions(saved.id, permissionIds);
    }

    return rolesService.getById(saved.id);
  },

  async update(id: string, input: UpdateRoleInput): Promise<RoleDetailDto> {
    const role = await rolesRepository.findById(id);
    if (!role) throw AppError.notFound("ROLE_NOT_FOUND", "Role not found");
    if (role.isSystem) {
      // Renaming would also desync `seedRolesAndPermissions.ts`'s
      // find-by-name lookups for this same row — see the AddRoleIsSystem
      // migration's doc comment.
      throw AppError.forbidden("ROLE_SYSTEM_PROTECTED", "This is a built-in role and cannot be renamed or deleted");
    }

    if (input.name !== undefined && input.name !== role.name) {
      const existing = await rolesRepository.findByName(input.name);
      if (existing) throw AppError.conflict("ROLE_NAME_EXISTS", "A role with this name already exists");
      role.name = input.name;
    }
    if (input.description !== undefined) role.description = input.description;

    await rolesRepository.save(role);
    return rolesService.getById(id);
  },

  async updatePermissions(id: string, permissionIds: string[]): Promise<RoleDetailDto> {
    const role = await rolesRepository.findById(id);
    if (!role) throw AppError.notFound("ROLE_NOT_FOUND", "Role not found");
    if (role.name === SUPER_ADMIN_ROLE_NAME) {
      throw AppError.forbidden(
        "ROLE_SUPER_ADMIN_LOCKED",
        "Super Administrator's permissions are fixed at every permission that exists and cannot be edited",
      );
    }

    const uniqueIds = Array.from(new Set(permissionIds));
    await assertPermissionIdsExist(uniqueIds);
    await rolesRepository.replacePermissions(id, uniqueIds);
    return rolesService.getById(id);
  },

  async remove(id: string): Promise<void> {
    const role = await rolesRepository.findById(id);
    if (!role) throw AppError.notFound("ROLE_NOT_FOUND", "Role not found");
    if (role.isSystem) {
      throw AppError.forbidden("ROLE_SYSTEM_PROTECTED", "This is a built-in role and cannot be renamed or deleted");
    }

    // Pre-check rather than letting the FK's RESTRICT_ON_DELETE
    // (entities/master/User.ts) surface as a raw, engine-specific
    // constraint error — same reasoning as applications.service.ts's
    // `countModules` guard before deleting an Application.
    const userCount = await rolesRepository.countUsersForRole(id);
    if (userCount > 0) {
      throw AppError.conflict(
        "ROLE_IN_USE",
        `This role is still assigned to ${userCount} user(s). Reassign them before deleting the role.`,
      );
    }

    await rolesRepository.remove(role);
  },
};

async function assertPermissionIdsExist(permissionIds: string[]): Promise<void> {
  if (permissionIds.length === 0) return;
  const found = await rolesRepository.findPermissionsByIds(permissionIds);
  if (found.length !== permissionIds.length) {
    const foundIds = new Set(found.map((p) => p.id));
    const missing = permissionIds.filter((id) => !foundIds.has(id));
    throw AppError.badRequest("INVALID_PERMISSION_IDS", `Unknown permission id(s): ${missing.join(", ")}`);
  }
}
