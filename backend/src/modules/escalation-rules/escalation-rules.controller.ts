import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { paginationQuerySchema } from "../../utils/pagination";
import { escalationRulesService } from "./escalation-rules.service";
import { auditLogService, auditActorFrom, auditContextFrom } from "../audit/auditLog.service";
import { AUDIT_ACTIONS } from "../audit/auditLog.types";

export const escalationRulesController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const query = paginationQuerySchema.parse(req.query);
    sendSuccess(res, await escalationRulesService.list(query));
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await escalationRulesService.getById(req.params.id));
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    const dto = await escalationRulesService.create(req.body);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.ESCALATION_RULE_CREATED,
      entityType: "EscalationRule",
      entityId: dto.id,
      newValue: dto,
      context: auditContextFrom(req),
    });
    sendSuccess(res, dto, 201);
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    const dto = await escalationRulesService.update(req.params.id, req.body);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.ESCALATION_RULE_UPDATED,
      entityType: "EscalationRule",
      entityId: dto.id,
      newValue: dto,
      context: auditContextFrom(req),
    });
    sendSuccess(res, dto);
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    await escalationRulesService.remove(req.params.id);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.ESCALATION_RULE_DELETED,
      entityType: "EscalationRule",
      entityId: req.params.id,
      context: auditContextFrom(req),
    });
    sendSuccess(res, { message: "Escalation rule deleted" });
  }),
};
