import { portalApi } from "./portalApi";
import type { ApiSuccess } from "./api";
import type { CustomerDashboardDto, CustomerDashboardFilterParams } from "../types/dashboard";

/** PRD §29 — the customer portal's own dashboard, backed by GET /dashboards/customer (authenticateTenant, the caller's own tenant store). */
export const customerDashboardService = {
  async get(filter: CustomerDashboardFilterParams): Promise<CustomerDashboardDto> {
    const res = await portalApi.get<ApiSuccess<CustomerDashboardDto>>("/dashboards/customer", { params: filter });
    return res.data.data;
  },
};
