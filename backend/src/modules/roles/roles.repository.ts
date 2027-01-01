import { AppDataSource } from "../../database/data-source";
import { Role } from "../../entities/master/Role";
import { Permission } from "../../entities/master/Permission";
import { RolePermission } from "../../entities/master/RolePermission";
import { User } from "../../entities/master/User";

export const rolesRepository = {
  repo: () => AppDataSource.getRepository(Role),
  permissionRepo: () => AppDataSource.getRepository(Permission),
  rolePermissionRepo: () => AppDataSource.getRepository(RolePermission),

  /** Unpaginated by design — this is the same contract `GET /roles` already had before this gap-fix (UsersPage.tsx's role dropdown expects a plain array), and even a heavily-customized install has, realistically, a few dozen roles at most. */
  list() {
    return rolesRepository.repo().find({ order: { name: "ASC" } });
  },

  findById(id: string) {
    return rolesRepository.repo().findOne({ where: { id } });
  },

  findByName(name: string) {
    return rolesRepository.repo().findOne({ where: { name } });
  },

  /**
   * How many granted permissions each role has, in one query rather than
   * N+1 — keyed by role id for the list DTO's `permissionCount`. Joins to
   * `role` explicitly rather than selecting the raw `role_id` column
   * directly, since `RolePermission.role` is a relation, not a scalar
   * property TypeORM's query builder can address by its DB column name.
   */
  async permissionCountsByRole(): Promise<Map<string, number>> {
    const rows = await rolesRepository
      .rolePermissionRepo()
      .createQueryBuilder("rp")
      .leftJoin("rp.role", "role")
      .select("role.id", "roleId")
      .addSelect("COUNT(*)", "count")
      .groupBy("role.id")
      .getRawMany<{ roleId: string; count: string }>();
    return new Map(rows.map((r) => [r.roleId, Number(r.count)]));
  },

  /** Same shape and reasoning as `permissionCountsByRole` — how many master `User` rows have each role, for the list DTO's `userCount` and for `roles.service.ts`'s pre-delete guard. */
  async userCountsByRole(): Promise<Map<string, number>> {
    const rows = await AppDataSource.getRepository(User)
      .createQueryBuilder("u")
      .leftJoin("u.role", "role")
      .select("role.id", "roleId")
      .addSelect("COUNT(*)", "count")
      .groupBy("role.id")
      .getRawMany<{ roleId: string; count: string }>();
    return new Map(rows.map((r) => [r.roleId, Number(r.count)]));
  },

  countUsersForRole(roleId: string) {
    return AppDataSource.getRepository(User).count({ where: { role: { id: roleId } } });
  },

  /** The ids of every permission currently granted to a role — feeds `RoleDetailDto.permissionIds`. */
  async permissionIdsForRole(roleId: string): Promise<string[]> {
    const rows = await rolesRepository
      .rolePermissionRepo()
      .find({ where: { role: { id: roleId } }, relations: { permission: true } });
    return rows.map((rp) => rp.permission.id);
  },

  listAllPermissions() {
    return rolesRepository.permissionRepo().find({ order: { module: "ASC", action: "ASC" } });
  },

  findPermissionsByIds(ids: string[]) {
    if (ids.length === 0) return Promise.resolve([]);
    return rolesRepository
      .permissionRepo()
      .createQueryBuilder("p")
      .where("p.id IN (:...ids)", { ids })
      .getMany();
  },

  save(role: Role) {
    return rolesRepository.repo().save(role);
  },

  async remove(role: Role) {
    await rolesRepository.repo().remove(role);
  },

  /**
   * Replaces a role's entire granted-permission set inside one transaction
   * — a plain delete-then-insert pair would leave the role with zero
   * permissions for a moment if the process died in between, which matters
   * more here than almost anywhere else in this codebase since this table
   * is what every `requirePermission()` check ultimately reads.
   */
  async replacePermissions(roleId: string, permissionIds: string[]): Promise<void> {
    await AppDataSource.transaction(async (manager) => {
      await manager.delete(RolePermission, { role: { id: roleId } });
      if (permissionIds.length === 0) return;
      const rows = permissionIds.map((permissionId) =>
        manager.getRepository(RolePermission).create({
          role: { id: roleId } as Role,
          permission: { id: permissionId } as Permission,
        }),
      );
      await manager.save(RolePermission, rows);
    });
  },
};
