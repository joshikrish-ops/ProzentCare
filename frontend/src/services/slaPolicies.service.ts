import { api } from "./api";
import type { ApiSuccess } from "./api";
import type { PaginatedResult } from "../types/user";
import type { SlaPolicyDetailDto, SlaPolicyDto, SlaPolicyInput, SlaPolicyVersionInput } from "../types/slaPolicy";

export const slaPoliciesService = {
  async list(params: { page: number; pageSize: number; search?: string }) {
    const res = await api.get<ApiSuccess<PaginatedResult<SlaPolicyDto>>>("/sla/policies", {
      params: { sortBy: "name", sortDir: "ASC", ...params },
    });
    return res.data.data;
  },
  /** For dropdowns: the first 100 policies by name, active ones only. */
  async listActive() {
    const res = await this.list({ page: 1, pageSize: 100 });
    return res.items.filter((p) => p.isActive);
  },
  async getById(id: string) {
    const res = await api.get<ApiSuccess<SlaPolicyDetailDto>>(`/sla/policies/${id}`);
    return res.data.data;
  },
  /** A new policy takes no `null`s: a blank field is left out. */
  async create(input: SlaPolicyInput) {
    const body = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== null && v !== ""));
    const res = await api.post<ApiSuccess<SlaPolicyDto>>("/sla/policies", body);
    return res.data.data;
  },
  async update(id: string, input: SlaPolicyInput) {
    await api.put(`/sla/policies/${id}`, input);
  },
  async remove(id: string) {
    await api.delete(`/sla/policies/${id}`);
  },
  async setActive(id: string, active: boolean) {
    await api.put(`/sla/policies/${id}/${active ? "activate" : "deactivate"}`);
  },
  async createVersion(id: string, input: SlaPolicyVersionInput) {
    await api.post(`/sla/policies/${id}/versions`, input);
  },
};
