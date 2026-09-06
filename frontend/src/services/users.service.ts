import { api } from "./api";
import type { ApiSuccess } from "./api";
import type { PaginatedResult, Role, UserDto } from "../types/user";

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
  password: string;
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
  async remove(id: string) {
    await api.delete(`/users/${id}`);
  },
  async updateStatus(id: string, status: UserDto["status"]) {
    const res = await api.patch<ApiSuccess<UserDto>>(`/users/${id}/status`, { status });
    return res.data.data;
  },
};

export const rolesService = {
  async list() {
    const res = await api.get<ApiSuccess<Role[]>>("/roles");
    return res.data.data;
  },
};
