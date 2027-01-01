import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { usersService } from "./users.service";
import { AppError } from "../../utils/AppError";
import { paginationQuerySchema } from "../../utils/pagination";
import { auditLogService, auditActorFrom, auditContextFrom } from "../audit/auditLog.service";
import { AUDIT_ACTIONS } from "../audit/auditLog.types";

/** PRD §33's "User changes" — vendor-side `User` only (a customer's own users are tenant-scoped, out of this master log's reach, same reasoning as `entities/master/AuditLog.ts`'s doc comment). Written here, not in `users.service.ts`, so the service stays untouched and every call site keeps the exact `req`/actor/IP it already has. */
export const usersController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const query = paginationQuerySchema.parse(req.query);
    const result = await usersService.list(query);
    sendSuccess(res, result);
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    const user = await usersService.getById(req.params.id);
    sendSuccess(res, user);
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const user = await usersService.create(req.body, req.user.id);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.USER_CREATED,
      entityType: "User",
      entityId: user.id,
      newValue: user,
      context: auditContextFrom(req),
    });
    sendSuccess(res, user, 201);
  }),

  resendInvite: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    await usersService.resendInvite(req.params.id, req.user.id);
    sendSuccess(res, { message: "Setup invite resent" });
  }),

  /** Round-2 gap-fix (§26.3 "Reset Password") — admin-initiated, works for an already-active user (see `resendInvite` above, which only ever applies to a still-pending one). */
  adminResetPassword: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    await usersService.adminResetPassword(req.params.id, req.user.id);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.USER_PASSWORD_RESET_BY_ADMIN,
      entityType: "User",
      entityId: req.params.id,
      context: auditContextFrom(req),
    });
    sendSuccess(res, { message: "Password reset email sent" });
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const user = await usersService.update(req.params.id, req.body, req.user.id);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.USER_UPDATED,
      entityType: "User",
      entityId: user.id,
      newValue: user,
      context: auditContextFrom(req),
    });
    sendSuccess(res, user);
  }),

  updateStatus: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const user = await usersService.updateStatus(req.params.id, req.body, req.user.id);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.USER_STATUS_CHANGED,
      entityType: "User",
      entityId: user.id,
      newValue: { status: user.status },
      context: auditContextFrom(req),
    });
    sendSuccess(res, user);
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    await usersService.remove(req.params.id, req.user.id);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.USER_DELETED,
      entityType: "User",
      entityId: req.params.id,
      context: auditContextFrom(req),
    });
    sendSuccess(res, { message: "User deleted" });
  }),
};
