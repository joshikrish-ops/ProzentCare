import { portalApi } from "./portalApi";
import type { ApiSuccess } from "./api";
import type { PaginatedResult } from "../types/user";
import type { TenantUserDto } from "../types/tenantUser";

export interface ListPortalUsersParams {
  page: number;
  pageSize: number;
  sortBy?: string;
  sortDir?: "ASC" | "DESC";
  search?: string;
}

/**
 * Round-3 gap-fix (customer-portal self-service user management) — the
 * portal counterpart to services/customerUsers.service.ts, hitting
 * `/portal/users` (resolved from the tenant JWT, see
 * backend/src/modules/portal-users/portal-users.routes.ts) instead of the
 * vendor-run `/customers/:customerId/users`. Same payload shapes either
 * way — both surfaces share the one backend service.
 */
export interface CreatePortalUserInput {
  firstName: string;
  lastName: string;
  email: string;
  role: TenantUserDto["role"];
  /** Omit to send an account-setup invite instead of setting a password directly. */
  password?: string;
  phone?: string;
}

export interface UpdatePortalUserInput {
  firstName?: string;
  lastName?: string;
  phone?: string;
  role?: TenantUserDto["role"];
}

export const portalUsersService = {
  async list(params: ListPortalUsersParams) {
    const res = await portalApi.get<ApiSuccess<PaginatedResult<TenantUserDto>>>("/portal/users", { params });
    return res.data.data;
  },
  async create(input: CreatePortalUserInput) {
    const res = await portalApi.post<ApiSuccess<TenantUserDto>>("/portal/users", input);
    return res.data.data;
  },
  async update(id: string, input: UpdatePortalUserInput) {
    const res = await portalApi.put<ApiSuccess<TenantUserDto>>(`/portal/users/${id}`, input);
    return res.data.data;
  },
  async updateStatus(id: string, status: TenantUserDto["status"]) {
    const res = await portalApi.patch<ApiSuccess<TenantUserDto>>(`/portal/users/${id}/status`, { status });
    return res.data.data;
  },
  async remove(id: string) {
    await portalApi.delete(`/portal/users/${id}`);
  },
  async resetPassword(id: string) {
    await portalApi.post(`/portal/users/${id}/reset-password`);
  },
  async resendInvite(id: string) {
    await portalApi.post(`/portal/users/${id}/resend-invite`);
  },
};
