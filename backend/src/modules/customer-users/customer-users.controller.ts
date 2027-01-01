import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { customerUsersService } from "./customer-users.service";
import { AppError } from "../../utils/AppError";
import { paginationQuerySchema } from "../../utils/pagination";

/** `req.tenantDataSource` is guaranteed set by middleware/tenant.middleware.ts on every route this controller serves. */
function tenantDs(req: Request) {
  if (!req.tenantDataSource) throw AppError.internal("Tenant connection was not resolved");
  return req.tenantDataSource;
}

export const customerUsersController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const query = paginationQuerySchema.parse(req.query);
    const result = await customerUsersService.list(tenantDs(req), query);
    sendSuccess(res, result);
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    const user = await customerUsersService.getById(tenantDs(req), req.params.id);
    sendSuccess(res, user);
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    if (!req.customer) throw AppError.internal("Tenant connection was not resolved");
    const user = await customerUsersService.create(tenantDs(req), req.customer, req.body, req.user.id);
    sendSuccess(res, user, 201);
  }),

  /** Round-3 gap-fix — re-send the account-setup email for a still-"pending" customer user. */
  resendInvite: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    if (!req.customer) throw AppError.internal("Tenant connection was not resolved");
    await customerUsersService.resendInvite(tenantDs(req), req.customer, req.params.id, req.user.id);
    sendSuccess(res, { message: "Account setup email resent" });
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const user = await customerUsersService.update(tenantDs(req), req.params.id, req.body, req.user.id);
    sendSuccess(res, user);
  }),

  updateStatus: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const user = await customerUsersService.updateStatus(tenantDs(req), req.params.id, req.body, req.user.id);
    sendSuccess(res, user);
  }),

  /** Round-2 gap-fix (§26.3 "Reset Password") — the customer-user counterpart to users.controller.ts's `adminResetPassword`. */
  adminResetPassword: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    if (!req.customer) throw AppError.internal("Tenant connection was not resolved");
    await customerUsersService.adminResetPassword(tenantDs(req), req.customer, req.params.id, req.user.id);
    sendSuccess(res, { message: "Password reset email sent" });
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    await customerUsersService.remove(tenantDs(req), req.params.id, req.user.id);
    sendSuccess(res, { message: "Customer user deleted" });
  }),
};
