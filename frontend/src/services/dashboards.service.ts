import { api } from "./api";
import type { ApiSuccess } from "./api";
import type { AdminDashboardDto, SupportDashboardDto, SupportDashboardFilterParams } from "../types/dashboard";

/** PRD §30 (Support Dashboard, TICKET_VIEW) and §26.1 (Admin Dashboard, ADMIN_ACCESS) — both vendor-side, backed by GET /dashboards/support and GET /dashboards/admin. */
export const dashboardsService = {
  async getSupport(filter: SupportDashboardFilterParams): Promise<SupportDashboardDto> {
    const res = await api.get<ApiSuccess<SupportDashboardDto>>("/dashboards/support", { params: filter });
    return res.data.data;
  },

  async getAdmin(): Promise<AdminDashboardDto> {
    const res = await api.get<ApiSuccess<AdminDashboardDto>>("/dashboards/admin");
    return res.data.data;
  },
};
