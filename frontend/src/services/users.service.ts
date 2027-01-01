import { api } from "./api";
import type { ApiSuccess } from "./api";
import type { PaginatedResult, UserDto } from "../types/user";

export interface ListUsersParams {
  page: number;
  pageSize: number;
  sortBy?: string;
  sortDir?: "ASC" | "DESC";
  search?: string;
}

export interface CreateUserInput {
  firstName: string;
  lastName: string;
  email: string;
  roleId: string;
  /** PRD gap-fix (§9) — omit to invite the user without a password: they'll be created "pending" and emailed an account-setup link. */
  password?: string;
}

/** PUT /users/:id — deliberately narrower than create: email and password change through their own dedicated flows, not this generic edit. */
export interface UpdateUserInput {
  firstName?: string;
  lastName?: string;
  phone?: string;
  roleId?: string;
}

export const usersService = {
  async list(params: ListUsersParams) {
    const res = await api.get<ApiSuccess<PaginatedResult<UserDto>>>("/users", { params });
    return res.data.data;
  },
  async create(input: CreateUserInput) {
    const res = await api.post<ApiSuccess<UserDto>>("/users", input);
    return res.data.data;
  },
  async update(id: string, input: UpdateUserInput) {
    const res = await api.put<ApiSuccess<UserDto>>(`/users/${id}`, input);
    return res.data.data;
  },
  async remove(id: string) {
    await api.delete(`/users/${id}`);
  },
  /** "pending" is deliberately not an allowed target — see backend users.validation.ts's updateUserStatusSchema; it's a transitional state reached only via passwordless `create`, never set directly. */
  async updateStatus(id: string, status: "active" | "inactive" | "locked") {
    const res = await api.patch<ApiSuccess<UserDto>>(`/users/${id}/status`, { status });
    return res.data.data;
  },
  /** PRD gap-fix (§9) — re-send the account-setup email for a still-"pending" user. */
  async resendInvite(id: string) {
    await api.post(`/users/${id}/resend-invite`);
  },
  /** Round-2 gap-fix (§26.3 "Reset Password") — force a reset-password email for an already-active user. */
  async resetPassword(id: string) {
    await api.post(`/users/${id}/reset-password`);
  },
};

// `rolesService` moved to `roles.service.ts` as part of the Role & Permission
// Management gap-fix (it grew from a read-only `list()` into a full CRUD
// module) — import it from there instead.
