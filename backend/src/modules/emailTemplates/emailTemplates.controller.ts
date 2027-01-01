import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { AppError } from "../../utils/AppError";
import { emailTemplatesService } from "./emailTemplates.service";
import { auditLogService, auditActorFrom, auditContextFrom } from "../audit/auditLog.service";
import { AUDIT_ACTIONS } from "../audit/auditLog.types";

/** PRD gap-fix (§31/§36 "Configurable templates") — vendor-side only, `EMAIL_TEMPLATE_VIEW`/`EMAIL_TEMPLATE_UPDATE`-gated (see `emailTemplates.routes.ts`). */
export const emailTemplatesController = {
  list: asyncHandler(async (_req: Request, res: Response) => {
    sendSuccess(res, await emailTemplatesService.list());
  }),

  getByEvent: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await emailTemplatesService.getByEvent(req.params.event));
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const dto = await emailTemplatesService.update(req.params.event, req.body, `${req.user.firstName} ${req.user.lastName}`);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.EMAIL_TEMPLATE_UPDATED,
      entityType: "EmailTemplate",
      entityId: dto.event,
      newValue: dto,
      context: auditContextFrom(req),
    });
    sendSuccess(res, dto);
  }),

  reset: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const dto = await emailTemplatesService.resetToDefault(req.params.event);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.EMAIL_TEMPLATE_RESET,
      entityType: "EmailTemplate",
      entityId: dto.event,
      context: auditContextFrom(req),
    });
    sendSuccess(res, dto);
  }),

  /** Read-only rendering of draft content — no persistence, so no audit entry (nothing changed). */
  preview: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, emailTemplatesService.preview(req.params.event, req.body));
  }),
};
