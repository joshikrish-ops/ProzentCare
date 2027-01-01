import { api } from "./api";
import type { ApiSuccess } from "./api";
import type { PaginatedResult } from "../types/user";
import type { LeveledReferenceDto } from "../types/config";
import type { ListConfigParams, LeveledReferenceCreateInput, LeveledReferenceUpdateInput } from "./config.service";

/**
 * Sprint 24 (L1/L2/L3) — Support Levels are structurally identical to
 * Priorities/Severities (`LeveledReferenceDto`), reused as-is on the type
 * side, but they live at the top-level `/support-levels` (backend
 * support-levels.module.ts's own doc comment: "a Phase 2
 * escalation-routing concept, not a ticket field"), not under `/config` —
 * so `config.service.ts`'s `createConfigService` factory (which hardcodes
 * the `/config/` prefix) can't be reused directly. This is that same
 * factory's shape, hand-written against the different base path.
 */
export const supportLevelsService = {
  async list(params: ListConfigParams) {
    const res = await api.get<ApiSuccess<PaginatedResult<LeveledReferenceDto>>>("/support-levels", { params });
    return res.data.data;
  },
  async create(input: LeveledReferenceCreateInput) {
    const res = await api.post<ApiSuccess<LeveledReferenceDto>>("/support-levels", input);
    return res.data.data;
  },
  async update(id: string, input: LeveledReferenceUpdateInput) {
    const res = await api.put<ApiSuccess<LeveledReferenceDto>>(`/support-levels/${id}`, input);
    return res.data.data;
  },
  async remove(id: string) {
    await api.delete(`/support-levels/${id}`);
  },
};
