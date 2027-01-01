import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { AppError } from "../../utils/AppError";
import { paginationQuerySchema } from "../../utils/pagination";
import { slaPoliciesService } from "./sla-policies.service";
import { auditLogService, auditActorFrom, auditContextFrom } from "../audit/auditLog.service";
import { AUDIT_ACTIONS } from "../audit/auditLog.types";

export const slaPoliciesController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const query = paginationQuerySchema.parse(req.query);
    sendSuccess(res, await slaPoliciesService.list(query));
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await slaPoliciesService.getById(req.params.id));
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const dto = await slaPoliciesService.create(req.body, req.user.id);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.SLA_POLICY_CREATED,
      entityType: "SlaPolicy",
      entityId: dto.id,
      newValue: dto,
      context: auditContextFrom(req),
    });
    sendSuccess(res, dto, 201);
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    const dto = await slaPoliciesService.update(req.params.id, req.body);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.SLA_POLICY_UPDATED,
      entityType: "SlaPolicy",
      entityId: dto.id,
      newValue: dto,
      context: auditContextFrom(req),
    });
    sendSuccess(res, dto);
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    await slaPoliciesService.remove(req.params.id);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.SLA_POLICY_DELETED,
      entityType: "SlaPolicy",
      entityId: req.params.id,
      context: auditContextFrom(req),
    });
    sendSuccess(res, { message: "SLA policy deleted" });
  }),

  activate: asyncHandler(async (req: Request, res: Response) => {
    const dto = await slaPoliciesService.activate(req.params.id);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.SLA_POLICY_ACTIVATED,
      entityType: "SlaPolicy",
      entityId: dto.id,
      context: auditContextFrom(req),
    });
    sendSuccess(res, dto);
  }),

  deactivate: asyncHandler(async (req: Request, res: Response) => {
    const dto = await slaPoliciesService.deactivate(req.params.id);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.SLA_POLICY_DEACTIVATED,
      entityType: "SlaPolicy",
      entityId: dto.id,
      context: auditContextFrom(req),
    });
    sendSuccess(res, dto);
  }),

  listVersions: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await slaPoliciesService.listVersions(req.params.id));
  }),

  createVersion: asyncHandler(async (req: Request, res: Response) => {
    const dto = await slaPoliciesService.createVersion(req.params.id, req.body);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.SLA_POLICY_VERSION_CREATED,
      entityType: "SlaPolicy",
      entityId: req.params.id,
      newValue: dto,
      context: auditContextFrom(req),
    });
    sendSuccess(res, dto, 201);
  }),
};
