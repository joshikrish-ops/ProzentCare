import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { AppError } from "../../utils/AppError";
import { customerAuthService } from "./customerAuth.service";

export const customerAuthController = {
  login: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await customerAuthService.login(req.body));
  }),

  refresh: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await customerAuthService.refresh(req.body.refreshToken));
  }),

  logout: asyncHandler(async (req: Request, res: Response) => {
    if (!req.tenantUser) throw AppError.unauthorized();
    await customerAuthService.logout(req.tenantUser.customerId, req.tenantUser.id);
    sendSuccess(res, { message: "Logged out" });
  }),

  /** Round-2 gap-fix (New Gap 12) — the tenant-side counterpart to auth.controller.ts's `forgotPassword`. */
  forgotPassword: asyncHandler(async (req: Request, res: Response) => {
    const result = await customerAuthService.forgotPassword(req.body.customerCode, req.body.email);
    sendSuccess(res, { message: "If an account exists, a reset link has been sent", ...result });
  }),

  /** Round-2 gap-fix (New Gap 12) — the tenant-side counterpart to auth.controller.ts's `resetPassword`. */
  resetPassword: asyncHandler(async (req: Request, res: Response) => {
    await customerAuthService.resetPassword(req.body.customerCode, req.body.token, req.body.newPassword);
    sendSuccess(res, { message: "Password reset" });
  }),

  me: asyncHandler(async (req: Request, res: Response) => {
    if (!req.tenantUser) throw AppError.unauthorized();
    // authenticateTenant already loaded and validated the TenantUser for
    // this request — no need to re-query, unlike auth.service.ts's vendor
    // `me()`, which re-resolves permissions that aren't cached on `req.user`.
    sendSuccess(res, req.tenantUser);
  }),

  /** PRD gap-fix (§25/§26 "Profile" screen) — the tenant-side counterpart to auth.controller.ts's `updateProfile`. */
  updateProfile: asyncHandler(async (req: Request, res: Response) => {
    if (!req.tenantUser) throw AppError.unauthorized();
    const updated = await customerAuthService.updateProfile(req.tenantUser.customerId, req.tenantUser.id, req.body);
    sendSuccess(res, updated);
  }),

  /** PRD gap-fix (§25/§26 "Profile" screen) — the tenant-side counterpart to auth.controller.ts's `changePassword`. */
  changePassword: asyncHandler(async (req: Request, res: Response) => {
    if (!req.tenantUser) throw AppError.unauthorized();
    const tokens = await customerAuthService.changePassword(
      req.tenantUser.customerId,
      req.tenantUser.id,
      req.body.currentPassword,
      req.body.newPassword,
    );
    sendSuccess(res, { message: "Password changed", ...tokens });
  }),
};
