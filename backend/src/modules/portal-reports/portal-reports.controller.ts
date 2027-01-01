import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { AppError } from "../../utils/AppError";
import { portalReportsService } from "./portal-reports.service";
import { portalReportFilterSchema } from "./portal-reports.validation";
import { AuthenticatedTenantUser } from "../../types/express";

/**
 * Round-3 gap-fix (finding #2, Sprint 17) — `authenticateTenant`-gated only
 * (see `portal-reports.routes.ts`), no `requireTenantRole`: both tenant
 * roles reach every one of these five endpoints, and the PRD §4 "Limited"
 * grant for Customer User is enforced here via `scopeFor()`, not by keeping
 * the endpoint out of reach entirely.
 */

/**
 * PRD §4 distinguishes "View Own Tickets" (✓ for every role) from "View
 * Customer Tickets" (✓ Customer Admin, "-" Customer User) — see
 * `portal-reports.types.ts`'s header doc comment. A Customer User's reports
 * are scoped to tickets they created; a Customer Admin sees the whole
 * tenant.
 */
function scopeFor(tenantUser: AuthenticatedTenantUser): string | undefined {
  return tenantUser.role === "customer_user" ? tenantUser.id : undefined;
}

function requireTenantContext(req: Request): { ds: NonNullable<Request["tenantDataSource"]>; tenantUser: AuthenticatedTenantUser } {
  if (!req.tenantDataSource || !req.tenantUser) throw AppError.unauthorized();
  return { ds: req.tenantDataSource, tenantUser: req.tenantUser };
}

export const portalReportsController = {
  ticketSummary: asyncHandler(async (req: Request, res: Response) => {
    const { ds, tenantUser } = requireTenantContext(req);
    const filter = portalReportFilterSchema.parse(req.query);
    sendSuccess(res, await portalReportsService.ticketSummary(ds, filter, scopeFor(tenantUser)));
  }),

  application: asyncHandler(async (req: Request, res: Response) => {
    const { ds, tenantUser } = requireTenantContext(req);
    const filter = portalReportFilterSchema.parse(req.query);
    sendSuccess(res, await portalReportsService.application(ds, filter, scopeFor(tenantUser)));
  }),

  priority: asyncHandler(async (req: Request, res: Response) => {
    const { ds, tenantUser } = requireTenantContext(req);
    const filter = portalReportFilterSchema.parse(req.query);
    sendSuccess(res, await portalReportsService.priority(ds, filter, scopeFor(tenantUser)));
  }),

  severity: asyncHandler(async (req: Request, res: Response) => {
    const { ds, tenantUser } = requireTenantContext(req);
    const filter = portalReportFilterSchema.parse(req.query);
    sendSuccess(res, await portalReportsService.severity(ds, filter, scopeFor(tenantUser)));
  }),

  aging: asyncHandler(async (req: Request, res: Response) => {
    const { ds, tenantUser } = requireTenantContext(req);
    const filter = portalReportFilterSchema.parse(req.query);
    sendSuccess(res, await portalReportsService.aging(ds, filter, scopeFor(tenantUser)));
  }),
};
