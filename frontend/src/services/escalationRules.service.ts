import { api } from "./api";
import type { ApiSuccess } from "./api";
import type { PaginatedResult } from "../types/user";
import type { EscalationRuleDto, EscalationTriggerType } from "../types/escalationRule";

export interface ListEscalationRulesParams {
  page: number;
  pageSize: number;
  sortBy?: string;
  sortDir?: "ASC" | "DESC";
  search?: string;
}

export interface CreateEscalationRuleInput {
  name: string;
  description?: string;
  slaPolicyId?: string;
  triggerType: EscalationTriggerType;
  breachDurationMinutes?: number;
  fromSupportLevelId?: string;
  targetSupportGroupId: string;
  notifyEmails?: string;
  customerId?: string;
  applicationId?: string;
  priorityId?: string;
  severityId?: string;
}

export interface UpdateEscalationRuleInput {
  name?: string;
  description?: string;
  slaPolicyId?: string | null;
  triggerType?: EscalationTriggerType;
  breachDurationMinutes?: number | null;
  fromSupportLevelId?: string | null;
  targetSupportGroupId?: string;
  notifyEmails?: string | null;
  customerId?: string | null;
  applicationId?: string | null;
  priorityId?: string | null;
  severityId?: string | null;
  isActive?: boolean;
}

/**
 * Sprint 19 CRUD (backend/src/modules/escalation-rules), given its first
 * admin UI in Sprint 25 alongside the automatic-escalation evaluation those
 * rules now drive — mirrors `supportGroupsService`'s plain CRUD shape.
 */
export const escalationRulesService = {
  async list(params: ListEscalationRulesParams) {
    const res = await api.get<ApiSuccess<PaginatedResult<EscalationRuleDto>>>("/escalation/rules", { params });
    return res.data.data;
  },
  async getById(id: string) {
    const res = await api.get<ApiSuccess<EscalationRuleDto>>(`/escalation/rules/${id}`);
    return res.data.data;
  },
  async create(input: CreateEscalationRuleInput) {
    const res = await api.post<ApiSuccess<EscalationRuleDto>>("/escalation/rules", input);
    return res.data.data;
  },
  async update(id: string, input: UpdateEscalationRuleInput) {
    const res = await api.put<ApiSuccess<EscalationRuleDto>>(`/escalation/rules/${id}`, input);
    return res.data.data;
  },
  async remove(id: string) {
    await api.delete(`/escalation/rules/${id}`);
  },
};
