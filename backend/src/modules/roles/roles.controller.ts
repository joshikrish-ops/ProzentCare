import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { rolesService } from "./roles.service";
import { auditLogService, auditActorFrom, auditContextFrom } from "../audit/auditLog.service";
import { AUDIT_ACTIONS } from "../audit/auditLog.types";

/** Role & Permission Management gap-fix — PRD §33's "Configuration changes" bucket (same master audit log `categories.controller.ts`/`emailTemplates` already write to), since granting or revoking what a role can do is exactly that kind of platform-level change. */
export const rolesController = {
  list: asyncHandler(async (_req: Request, res: Response) => {
    sendSuccess(res, await rolesService.list());
  }),

  listPermissions: asyncHandler(async (_req: Request, res: Response) => {
    sendSuccess(res, await rolesService.listPermissions());
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await rolesService.getById(req.params.id));
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    const dto = await rolesService.create(req.body);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.ROLE_CREATED,
      entityType: "Role",
      entityId: dto.id,
      newValue: dto,
      context: auditContextFrom(req),
    });
    sendSuccess(res, dto, 201);
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    const dto = await rolesService.update(req.params.id, req.body);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.ROLE_UPDATED,
      entityType: "Role",
      entityId: dto.id,
      newValue: { name: dto.name, description: dto.description },
      context: auditContextFrom(req),
    });
    sendSuccess(res, dto);
  }),

  updatePermissions: asyncHandler(async (req: Request, res: Response) => {
    const dto = await rolesService.updatePermissions(req.params.id, req.body.permissionIds);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.ROLE_PERMISSIONS_UPDATED,
      entityType: "Role",
      entityId: dto.id,
      newValue: { permissionIds: dto.permissionIds },
      context: auditContextFrom(req),
    });
    sendSuccess(res, dto);
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    await rolesService.remove(req.params.id);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.ROLE_DELETED,
      entityType: "Role",
      entityId: req.params.id,
      context: auditContextFrom(req),
    });
    sendSuccess(res, { message: "Role deleted" });
  }),
};
