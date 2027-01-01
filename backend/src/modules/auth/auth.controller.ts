import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { authService } from "./auth.service";
import { AppError } from "../../utils/AppError";
import { auditLogService, auditActorFrom, auditContextFrom } from "../audit/auditLog.service";
import { AUDIT_ACTIONS } from "../audit/auditLog.types";

export const authController = {
  /**
   * PRD §33's "Login" audit event, both outcomes: `auth.service.ts` itself
   * is untouched (Sprint 2 code, already verified, and login has no
   * `req`/IP/user-agent to record without one) — the audit write happens
   * here instead, after success, or in the `catch` before re-throwing so a
   * failed attempt is still recorded (with whatever email was attempted,
   * never the password) and the caller still sees the original error.
   */
  login: asyncHandler(async (req: Request, res: Response) => {
    try {
      const result = await authService.login(req.body);
      await auditLogService.record({
        actor: { id: result.user.id, name: `${result.user.firstName} ${result.user.lastName}`, email: result.user.email },
        action: AUDIT_ACTIONS.LOGIN,
        entityType: "Session",
        entityId: result.user.id,
        context: auditContextFrom(req),
      });
      sendSuccess(res, result);
    } catch (err) {
      await auditLogService.record({
        actor: null,
        action: AUDIT_ACTIONS.LOGIN_FAILED,
        entityType: "Session",
        newValue: { email: req.body?.email, reason: err instanceof AppError ? err.code : "UNKNOWN" },
        context: auditContextFrom(req),
      });
      throw err;
    }
  }),

  refresh: asyncHandler(async (req: Request, res: Response) => {
    const tokens = await authService.refresh(req.body.refreshToken);
    sendSuccess(res, tokens);
  }),

  logout: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const actor = auditActorFrom(req);
    await authService.logout(req.user.id);
    await auditLogService.record({
      actor,
      action: AUDIT_ACTIONS.LOGOUT,
      entityType: "Session",
      entityId: req.user.id,
      context: auditContextFrom(req),
    });
    sendSuccess(res, { message: "Logged out" });
  }),

  me: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const me = await authService.me(req.user.id);
    sendSuccess(res, me);
  }),

  forgotPassword: asyncHandler(async (req: Request, res: Response) => {
    const result = await authService.forgotPassword(req.body.email);
    // Same shape whether or not the email existed — see auth.service.ts.
    sendSuccess(res, { message: "If that email exists, a reset link has been sent.", ...result });
  }),

  resetPassword: asyncHandler(async (req: Request, res: Response) => {
    await authService.resetPassword(req.body.token, req.body.newPassword);
    sendSuccess(res, { message: "Password has been reset. Please log in." });
  }),

  updateProfile: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const updated = await authService.updateProfile(req.user.id, req.body);
    sendSuccess(res, updated);
  }),

  changePassword: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const tokens = await authService.changePassword(req.user.id, req.body.currentPassword, req.body.newPassword);
    sendSuccess(res, { message: "Password changed", ...tokens });
  }),
};
