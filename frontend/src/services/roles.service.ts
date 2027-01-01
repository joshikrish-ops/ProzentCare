import { api } from "./api";
import type { ApiSuccess } from "./api";
import type { PermissionDto, RoleDetailDto, RoleDto } from "../types/role";

export interface CreateRoleInput {
  name: string;
  description?: string;
  permissionIds?: string[];
}

/** Deliberately narrower than create — renaming/describing a role and editing what it grants are two different actions (and two different audit-log entries on the backend); see `updatePermissions` below for the other half. */
export interface UpdateRoleInput {
  name?: string;
  description?: string;
}

/**
 * Role & Permission Management gap-fix — the write side `users.service.ts`'s
 * old read-only `rolesService.list()` never had. That method has moved here;
 * `UsersPage.tsx`'s role dropdown now imports it from this module instead.
 */
export const rolesService = {
  async list() {
    const res = await api.get<ApiSuccess<RoleDto[]>>("/roles");
    return res.data.data;
  },
  async listPermissions() {
    const res = await api.get<ApiSuccess<PermissionDto[]>>("/roles/permissions");
    return res.data.data;
  },
  async getById(id: string) {
    const res = await api.get<ApiSuccess<RoleDetailDto>>(`/roles/${id}`);
    return res.data.data;
  },
  async create(input: CreateRoleInput) {
    const res = await api.post<ApiSuccess<RoleDetailDto>>("/roles", input);
    return res.data.data;
  },
  async update(id: string, input: UpdateRoleInput) {
    const res = await api.put<ApiSuccess<RoleDetailDto>>(`/roles/${id}`, input);
    return res.data.data;
  },
  /** Full desired permission set, not a delta — matches `PUT /roles/:id/permissions`'s contract. */
  async updatePermissions(id: string, permissionIds: string[]) {
    const res = await api.put<ApiSuccess<RoleDetailDto>>(`/roles/${id}/permissions`, { permissionIds });
    return res.data.data;
  },
  async remove(id: string) {
    await api.delete(`/roles/${id}`);
  },
};
