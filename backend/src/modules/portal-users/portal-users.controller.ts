import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { AppError } from "../../utils/AppError";
import { paginationQuerySchema } from "../../utils/pagination";
import { customerUsersService } from "../customer-users/customer-users.service";

/**
 * Round-3 gap-fix (customer-portal self-service user management) — a
 * Customer Administrator managing their own org's users FROM the customer
 * portal itself (PRD §3.2/§4's "Manage Users" grant), as opposed to
 * customer-users.controller.ts's vendor-run admin tool at
 * `/customers/:customerId/users`. Deliberately thin: every action here
 * delegates straight to `customerUsersService` (already generic over any
 * `DataSource` — see that module's repository doc comment), so there is
 * exactly one place the actual create/update/status/reset-password/
 * resend-invite/remove logic lives. `req.tenantUser`/`req.customer`/
 * `req.tenantDataSource` are all set by `authenticateTenant`; the
 * `requireTenantRole("customer_admin")` route guard is what stops a plain
 * Customer User from reaching any of this.
 */
function requireTenantContext(req: Request) {
  if (!req.tenantUser || !req.customer || !req.tenantDataSource) throw AppError.unauthorized();
  return { tenantUser: req.tenantUser, customer: req.customer, ds: req.tenantDataSource };
}

export const portalUsersController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const { ds } = requireTenantContext(req);
    const query = paginationQuerySchema.parse(req.query);
    sendSuccess(res, await customerUsersService.list(ds, query));
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    const { ds } = requireTenantContext(req);
    sendSuccess(res, await customerUsersService.getById(ds, req.params.id));
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    const { ds, customer, tenantUser } = requireTenantContext(req);
    const user = await customerUsersService.create(ds, customer, req.body, tenantUser.id);
    sendSuccess(res, user, 201);
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    const { ds, tenantUser } = requireTenantContext(req);
    sendSuccess(res, await customerUsersService.update(ds, req.params.id, req.body, tenantUser.id));
  }),

  updateStatus: asyncHandler(async (req: Request, res: Response) => {
    const { ds, tenantUser } = requireTenantContext(req);
    sendSuccess(res, await customerUsersService.updateStatus(ds, req.params.id, req.body, tenantUser.id));
  }),

  resetPassword: asyncHandler(async (req: Request, res: Response) => {
    const { ds, customer, tenantUser } = requireTenantContext(req);
    await customerUsersService.adminResetPassword(ds, customer, req.params.id, tenantUser.id);
    sendSuccess(res, { message: "Password reset email sent" });
  }),

  resendInvite: asyncHandler(async (req: Request, res: Response) => {
    const { ds, customer, tenantUser } = requireTenantContext(req);
    await customerUsersService.resendInvite(ds, customer, req.params.id, tenantUser.id);
    sendSuccess(res, { message: "Account setup email resent" });
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    const { ds, tenantUser } = requireTenantContext(req);
    await customerUsersService.remove(ds, req.params.id, tenantUser.id);
    sendSuccess(res, { message: "User deleted" });
  }),
};
