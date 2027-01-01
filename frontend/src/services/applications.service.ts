import { api } from "./api";
import type { ApiSuccess } from "./api";
import type { PaginatedResult } from "../types/user";
import type { ApplicationDto } from "../types/application";

export interface ListApplicationsParams {
  page: number;
  pageSize: number;
  sortBy?: string;
  sortDir?: "ASC" | "DESC";
  search?: string;
}

export interface CreateApplicationInput {
  name: string;
  code: string;
  description?: string;
  version?: string;
  logo?: string;
  owner?: string;
}

export type UpdateApplicationInput = Partial<CreateApplicationInput>;

export const applicationsService = {
  async list(params: ListApplicationsParams) {
    const res = await api.get<ApiSuccess<PaginatedResult<ApplicationDto>>>("/applications", { params });
    return res.data.data;
  },
  async getById(id: string) {
    const res = await api.get<ApiSuccess<ApplicationDto>>(`/applications/${id}`);
    return res.data.data;
  },
  async create(input: CreateApplicationInput) {
    const res = await api.post<ApiSuccess<ApplicationDto>>("/applications", input);
    return res.data.data;
  },
  async update(id: string, input: UpdateApplicationInput) {
    const res = await api.put<ApiSuccess<ApplicationDto>>(`/applications/${id}`, input);
    return res.data.data;
  },
  async updateStatus(id: string, status: ApplicationDto["status"]) {
    const res = await api.patch<ApiSuccess<ApplicationDto>>(`/applications/${id}/status`, { status });
    return res.data.data;
  },
  /** Only succeeds server-side when the application has no modules — see applications.service.ts on the backend. */
  async remove(id: string) {
    await api.delete(`/applications/${id}`);
  },
};
