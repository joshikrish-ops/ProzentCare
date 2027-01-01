import { api } from "./api";
import type { ApiSuccess } from "./api";
import type { PaginatedResult } from "../types/user";
import type { CategoryDto, LeveledReferenceDto, StatusDto, TicketTypeDto } from "../types/config";

export interface ListConfigParams {
  page: number;
  pageSize: number;
  sortBy?: string;
  sortDir?: "ASC" | "DESC";
  search?: string;
}

/**
 * The frontend half of the backend's `referenceData.ts` factory — one
 * generic CRUD client for PRD §26.5's five configuration resources, built
 * once and instantiated per resource below rather than five near-identical
 * service files (development plan's Sprint 4 note, applied on both ends).
 */
function createConfigService<TDto, TCreate extends object, TUpdate extends object>(basePath: string) {
  return {
    async list(params: ListConfigParams) {
      const res = await api.get<ApiSuccess<PaginatedResult<TDto>>>(`/config/${basePath}`, { params });
      return res.data.data;
    },
    async create(input: TCreate) {
      const res = await api.post<ApiSuccess<TDto>>(`/config/${basePath}`, input);
      return res.data.data;
    },
    async update(id: string, input: TUpdate) {
      const res = await api.put<ApiSuccess<TDto>>(`/config/${basePath}/${id}`, input);
      return res.data.data;
    },
    async remove(id: string) {
      await api.delete(`/config/${basePath}/${id}`);
    },
  };
}

export interface TicketTypeCreateInput {
  name: string;
  description?: string;
}
export type TicketTypeUpdateInput = Partial<TicketTypeCreateInput> & { status?: TicketTypeDto["status"] };
export const ticketTypesService = createConfigService<TicketTypeDto, TicketTypeCreateInput, TicketTypeUpdateInput>("ticket-types");

export interface CategoryCreateInput {
  name: string;
  description?: string;
  applicationId?: string | null;
}
export type CategoryUpdateInput = Partial<CategoryCreateInput> & { status?: CategoryDto["status"] };
export const categoriesService = createConfigService<CategoryDto, CategoryCreateInput, CategoryUpdateInput>("categories");

export interface LeveledReferenceCreateInput {
  name: string;
  code: string;
  description?: string;
  level: number;
}
export type LeveledReferenceUpdateInput = Partial<LeveledReferenceCreateInput> & { status?: LeveledReferenceDto["status"] };
export const prioritiesService = createConfigService<LeveledReferenceDto, LeveledReferenceCreateInput, LeveledReferenceUpdateInput>(
  "priorities",
);
export const severitiesService = createConfigService<LeveledReferenceDto, LeveledReferenceCreateInput, LeveledReferenceUpdateInput>(
  "severities",
);

export interface StatusCreateInput {
  name: string;
  code: string;
  description?: string;
  isInitial?: boolean;
  isResolved?: boolean;
  isClosed?: boolean;
}
export type StatusUpdateInput = Partial<StatusCreateInput> & { status?: StatusDto["status"] };
export const statusesService = createConfigService<StatusDto, StatusCreateInput, StatusUpdateInput>("statuses");
