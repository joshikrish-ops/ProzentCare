import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { AppError } from "../../utils/AppError";
import { dashboardsService } from "./dashboards.service";
import { customerDashboardFilterSchema, supportDashboardFilterSchema } from "./dashboards.validation";

export const dashboardsController = {
  /** PRD §29 — customer-portal (`authenticateTenant`), the caller's own tenant store. */
  customer: asyncHandler(async (req: Request, res: Response) => {
    if (!req.tenantDataSource) throw AppError.unauthorized();
    const filter = customerDashboardFilterSchema.parse(req.query);
    sendSuccess(res, await dashboardsService.getCustomerDashboard(req.tenantDataSource, filter));
  }),

  /** PRD §30 — vendor-side (`authenticate` + `TICKET_VIEW`), master-store cross-customer index. */
  support: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const filter = supportDashboardFilterSchema.parse(req.query);
    sendSuccess(res, await dashboardsService.getSupportDashboard(filter, req.user.id));
  }),

  /** PRD §26.1 — vendor-side (`authenticate` + `ADMIN_ACCESS`), whole-platform snapshot. */
  admin: asyncHandler(async (_req: Request, res: Response) => {
    sendSuccess(res, await dashboardsService.getAdminDashboard());
  }),
};
