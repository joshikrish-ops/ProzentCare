import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { categoriesService } from "./categories.service";
import { AppError } from "../../utils/AppError";
import { paginationQuerySchema } from "../../utils/pagination";
import { auditLogService, auditActorFrom, auditContextFrom } from "../audit/auditLog.service";
import { AUDIT_ACTIONS } from "../audit/auditLog.types";

/** PRD §33's "Configuration changes" — the fifth PRD §26.5 reference table (see `referenceData.ts`'s own audit wiring for the other four). Categories stayed a bespoke module (Sprint 4: scoped uniqueness against an optional Application relation), so it gets its own three call sites rather than the generic factory's. */
export const categoriesController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const query = paginationQuerySchema.parse(req.query);
    sendSuccess(res, await categoriesService.list(query));
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await categoriesService.getById(req.params.id));
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const dto = await categoriesService.create(req.body, req.user.id);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.CONFIG_CREATED,
      entityType: "Category",
      entityId: dto.id,
      newValue: dto,
      context: auditContextFrom(req),
    });
    sendSuccess(res, dto, 201);
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const dto = await categoriesService.update(req.params.id, req.body, req.user.id);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.CONFIG_UPDATED,
      entityType: "Category",
      entityId: dto.id,
      newValue: dto,
      context: auditContextFrom(req),
    });
    sendSuccess(res, dto);
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    await categoriesService.remove(req.params.id, req.user.id);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.CONFIG_DELETED,
      entityType: "Category",
      entityId: req.params.id,
      context: auditContextFrom(req),
    });
    sendSuccess(res, { message: "Category deleted" });
  }),
};
