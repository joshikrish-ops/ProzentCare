import { api } from "./api";
import type { ApiSuccess } from "./api";
import type { PaginatedResult } from "../types/user";
import type { TenantUserDto } from "../types/tenantUser";

export interface ListCustomerUsersParams {
  page: number;
  pageSize: number;
  sortBy?: string;
  sortDir?: "ASC" | "DESC";
  search?: string;
}

export interface CreateCustomerUserInput {
  firstName: string;
  lastName: string;
  email: string;
  role: TenantUserDto["role"];
  /** Round-3 gap-fix — omit to send an account-setup invite instead of setting a password directly (mirrors users.service.ts's own invite-checkbox pattern). */
  password?: string;
  phone?: string;
}

/** PUT /customers/:customerId/users/:id — email and password change through their own dedicated flows, not this generic edit. */
export interface UpdateCustomerUserInput {
  firstName?: string;
  lastName?: string;
  phone?: string;
  role?: TenantUserDto["role"];
}

/** Every call is scoped to one customer's tenant store — see backend/src/middleware/tenant.middleware.ts. */
export const customerUsersService = {
  async list(customerId: string, params: ListCustomerUsersParams) {
    const res = await api.get<ApiSuccess<PaginatedResult<TenantUserDto>>>(`/customers/${customerId}/users`, { params });
    return res.data.data;
  },
  async create(customerId: string, input: CreateCustomerUserInput) {
    const res = await api.post<ApiSuccess<TenantUserDto>>(`/customers/${customerId}/users`, input);
    return res.data.data;
  },
  async update(customerId: string, id: string, input: UpdateCustomerUserInput) {
    const res = await api.put<ApiSuccess<TenantUserDto>>(`/customers/${customerId}/users/${id}`, input);
    return res.data.data;
  },
  async updateStatus(customerId: string, id: string, status: TenantUserDto["status"]) {
    const res = await api.patch<ApiSuccess<TenantUserDto>>(`/customers/${customerId}/users/${id}/status`, { status });
    return res.data.data;
  },
  async remove(customerId: string, id: string) {
    await api.delete(`/customers/${customerId}/users/${id}`);
  },
  /** Round-2 gap-fix (§26.3 "Reset Password") — force a reset-password email for an already-active customer user. */
  async resetPassword(customerId: string, id: string) {
    await api.post(`/customers/${customerId}/users/${id}/reset-password`);
  },
  /** Round-3 gap-fix — re-send the account-setup email for a still-"pending" customer user. */
  async resendInvite(customerId: string, id: string) {
    await api.post(`/customers/${customerId}/users/${id}/resend-invite`);
  },
};
