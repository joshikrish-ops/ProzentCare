import { api } from "./api";
import type { ApiSuccess } from "./api";
import type { PaginatedResult } from "../types/user";
import type { SupportGroupAssignableUserDto, SupportGroupDetailDto, SupportGroupDto, SupportGroupMemberDto, SupportGroupMemberRole, SupportGroupStatus } from "../types/supportGroup";

export interface ListSupportGroupsParams {
  page: number;
  pageSize: number;
  sortBy?: string;
  sortDir?: "ASC" | "DESC";
  search?: string;
}

export interface CreateSupportGroupInput {
  name: string;
  description?: string;
  supportLevelId: string;
}

export interface UpdateSupportGroupInput {
  name?: string;
  description?: string;
  supportLevelId?: string;
  status?: SupportGroupStatus;
}

export interface AddSupportGroupMemberInput {
  userId: string;
  role?: SupportGroupMemberRole;
}

/**
 * Sprint 24 (L1/L2/L3) — mirrors `businessCalendarsService`'s shape: a
 * plain CRUD list/detail pair plus a focused sub-resource (membership),
 * since a group's roster is managed as its own step in the admin UI
 * (`getById`'s detail fetch + inline add/remove), matching Business
 * Calendars' hours/holidays precedent (Sprint 20).
 */
export const supportGroupsService = {
  async list(params: ListSupportGroupsParams) {
    const res = await api.get<ApiSuccess<PaginatedResult<SupportGroupDto>>>("/support-groups", { params });
    return res.data.data;
  },
  async getById(id: string) {
    const res = await api.get<ApiSuccess<SupportGroupDetailDto>>(`/support-groups/${id}`);
    return res.data.data;
  },
  async create(input: CreateSupportGroupInput) {
    const res = await api.post<ApiSuccess<SupportGroupDetailDto>>("/support-groups", input);
    return res.data.data;
  },
  async update(id: string, input: UpdateSupportGroupInput) {
    const res = await api.put<ApiSuccess<SupportGroupDetailDto>>(`/support-groups/${id}`, input);
    return res.data.data;
  },
  async remove(id: string) {
    await api.delete(`/support-groups/${id}`);
  },
  /** The "add member" dialog's candidate dropdown — active vendor users in an assignable support role. */
  async listAssignableUsers() {
    const res = await api.get<ApiSuccess<SupportGroupAssignableUserDto[]>>("/support-groups/assignable-users");
    return res.data.data;
  },
  async addMember(groupId: string, input: AddSupportGroupMemberInput) {
    const res = await api.post<ApiSuccess<SupportGroupMemberDto>>(`/support-groups/${groupId}/members`, input);
    return res.data.data;
  },
  async removeMember(groupId: string, memberId: string) {
    await api.delete(`/support-groups/${groupId}/members/${memberId}`);
  },
};
