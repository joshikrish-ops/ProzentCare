import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { paginationQuerySchema } from "../../utils/pagination";
import { AppError } from "../../utils/AppError";
import { supportGroupsService } from "./support-groups.service";
import { auditLogService, auditActorFrom, auditContextFrom } from "../audit/auditLog.service";
import { AUDIT_ACTIONS } from "../audit/auditLog.types";

export const supportGroupsController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const query = paginationQuerySchema.parse(req.query);
    sendSuccess(res, await supportGroupsService.list(query));
  }),

  /** Sprint 24 (L1/L2/L3) — mounted before `/:id` in the router so `assignable-users` isn't captured as an id. */
  listAssignableUsers: asyncHandler(async (_req: Request, res: Response) => {
    sendSuccess(res, await supportGroupsService.listAssignableUsers());
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await supportGroupsService.getById(req.params.id));
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    const dto = await supportGroupsService.create(req.body);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.SUPPORT_GROUP_CREATED,
      entityType: "SupportGroup",
      entityId: dto.id,
      newValue: dto,
      context: auditContextFrom(req),
    });
    sendSuccess(res, dto, 201);
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    const dto = await supportGroupsService.update(req.params.id, req.body);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.SUPPORT_GROUP_UPDATED,
      entityType: "SupportGroup",
      entityId: dto.id,
      newValue: dto,
      context: auditContextFrom(req),
    });
    sendSuccess(res, dto);
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    await supportGroupsService.remove(req.params.id, req.user.id);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.SUPPORT_GROUP_DELETED,
      entityType: "SupportGroup",
      entityId: req.params.id,
      context: auditContextFrom(req),
    });
    sendSuccess(res, { message: "Support group deleted" });
  }),

  addMember: asyncHandler(async (req: Request, res: Response) => {
    const dto = await supportGroupsService.addMember(req.params.id, req.body);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.SUPPORT_GROUP_MEMBER_ADDED,
      entityType: "SupportGroup",
      entityId: req.params.id,
      newValue: dto,
      context: auditContextFrom(req),
    });
    sendSuccess(res, dto, 201);
  }),

  removeMember: asyncHandler(async (req: Request, res: Response) => {
    await supportGroupsService.removeMember(req.params.id, req.params.memberId);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.SUPPORT_GROUP_MEMBER_REMOVED,
      entityType: "SupportGroup",
      entityId: req.params.id,
      oldValue: { memberId: req.params.memberId },
      context: auditContextFrom(req),
    });
    sendSuccess(res, { message: "Support group member removed" });
  }),
};
