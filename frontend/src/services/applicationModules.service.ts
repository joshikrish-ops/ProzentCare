import { api } from "./api";
import type { ApiSuccess } from "./api";
import type { PaginatedResult } from "../types/user";
import type { ApplicationModuleDto } from "../types/applicationModule";

export interface ListApplicationModulesParams {
  page: number;
  pageSize: number;
  sortBy?: string;
  sortDir?: "ASC" | "DESC";
  search?: string;
}

export interface CreateApplicationModuleInput {
  name: string;
  code: string;
  description?: string;
}

export type UpdateApplicationModuleInput = Partial<CreateApplicationModuleInput> & { status?: ApplicationModuleDto["status"] };

export const applicationModulesService = {
  async list(applicationId: string, params: ListApplicationModulesParams) {
    const res = await api.get<ApiSuccess<PaginatedResult<ApplicationModuleDto>>>(`/applications/${applicationId}/modules`, {
      params,
    });
    return res.data.data;
  },
  async create(applicationId: string, input: CreateApplicationModuleInput) {
    const res = await api.post<ApiSuccess<ApplicationModuleDto>>(`/applications/${applicationId}/modules`, input);
    return res.data.data;
  },
  async update(applicationId: string, id: string, input: UpdateApplicationModuleInput) {
    const res = await api.put<ApiSuccess<ApplicationModuleDto>>(`/applications/${applicationId}/modules/${id}`, input);
    return res.data.data;
  },
  /** Only succeeds while the parent application still exists — a module can't outlive its application (see the FK's RESTRICT on the backend). */
  async remove(applicationId: string, id: string) {
    await api.delete(`/applications/${applicationId}/modules/${id}`);
  },
};
