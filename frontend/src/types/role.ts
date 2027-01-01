/**
 * Role & Permission Management gap-fix. Mirrors
 * backend/src/modules/roles/roles.types.ts. Kept separate from the minimal
 * `Role` shape in `types/user.ts` (still used as-is by UsersPage.tsx's role
 * dropdown, which only ever needed `id`/`name`) rather than widening that
 * type in place.
 */
export interface PermissionDto {
  id: string;
  name: string;
  description: string | null;
  module: string;
  action: string;
}

export interface RoleDto {
  id: string;
  name: string;
  description: string | null;
  status: "active" | "inactive";
  /** Blocks rename/delete everywhere in this UI; "Super Administrator" additionally blocks permission edits (checked by name — see roles.service.ts's SUPER_ADMIN_ROLE_NAME on the backend). */
  isSystem: boolean;
  permissionCount: number;
  userCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface RoleDetailDto extends RoleDto {
  permissionIds: string[];
}
