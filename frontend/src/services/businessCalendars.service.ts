import { api } from "./api";
import type { ApiSuccess } from "./api";
import type { PaginatedResult } from "../types/user";
import type { BusinessCalendarDetailDto, BusinessCalendarDto, BusinessCalendarHoursDto, BusinessCalendarStatus } from "../types/businessCalendar";

export interface ListBusinessCalendarsParams {
  page: number;
  pageSize: number;
  sortBy?: string;
  sortDir?: "ASC" | "DESC";
  search?: string;
}

export interface CreateBusinessCalendarInput {
  name: string;
  description?: string;
  timezone: string;
  isDefault?: boolean;
  status?: BusinessCalendarStatus;
}

export type UpdateBusinessCalendarInput = Partial<CreateBusinessCalendarInput>;

export interface BusinessCalendarHoursRow {
  dayOfWeek: number;
  isWorkingDay: boolean;
  startTime: string;
  endTime: string;
  breakStartTime?: string | null;
  breakEndTime?: string | null;
}

export interface CreateHolidayInput {
  date: string;
  name: string;
  startTime?: string | null;
  endTime?: string | null;
}

/** Sprint 20 — development plan §2. Mirrors `roles.service.ts`'s shape: a plain CRUD list/detail pair plus two focused sub-resource calls (hours/holidays), not a generic factory, since a calendar's week and holiday list are edited as their own steps in the admin UI. */
export const businessCalendarsService = {
  async list(params: ListBusinessCalendarsParams) {
    const res = await api.get<ApiSuccess<PaginatedResult<BusinessCalendarDto>>>("/business-calendars", { params });
    return res.data.data;
  },
  async getById(id: string) {
    const res = await api.get<ApiSuccess<BusinessCalendarDetailDto>>(`/business-calendars/${id}`);
    return res.data.data;
  },
  async create(input: CreateBusinessCalendarInput) {
    const res = await api.post<ApiSuccess<BusinessCalendarDetailDto>>("/business-calendars", input);
    return res.data.data;
  },
  async update(id: string, input: UpdateBusinessCalendarInput) {
    const res = await api.put<ApiSuccess<BusinessCalendarDetailDto>>(`/business-calendars/${id}`, input);
    return res.data.data;
  },
  async remove(id: string) {
    await api.delete(`/business-calendars/${id}`);
  },
  /** Replaces the full 7-row week at once, matching `PUT /business-calendars/:id/hours`'s all-or-nothing contract. */
  async replaceHours(id: string, hours: BusinessCalendarHoursRow[]) {
    const res = await api.put<ApiSuccess<BusinessCalendarHoursDto[]>>(`/business-calendars/${id}/hours`, { hours });
    return res.data.data;
  },
  async addHoliday(id: string, input: CreateHolidayInput) {
    const res = await api.post<ApiSuccess<{ id: string; date: string; name: string }>>(`/business-calendars/${id}/holidays`, input);
    return res.data.data;
  },
  async removeHoliday(id: string, holidayId: string) {
    await api.delete(`/business-calendars/${id}/holidays/${holidayId}`);
  },
};
