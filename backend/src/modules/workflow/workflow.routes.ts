import { Request, Response, Router } from "express";
import { PERMISSIONS } from "../../constants/permissions";
import { authenticate } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import { AppError } from "../../utils/AppError";
import { sendSuccess } from "../../utils/apiResponse";
import { asyncHandler } from "../../utils/asyncHandler";
import { auditActorFrom, auditContextFrom, auditLogService } from "../audit/auditLog.service";
import { AUDIT_ACTIONS } from "../audit/auditLog.types";
import { autoCloseService } from "./autoClose.service";
import { Who, workflowService } from "./workflow.service";
import { autoCloseSchema, createWorkflowSchema, definitionSchema, updateWorkflowSchema } from "./workflow.validation";

const who = (req: Request): Who => {
  const actor = auditActorFrom(req);
  if (!actor) throw AppError.unauthorized();
  return actor;
};
const handle = (fn: (req: Request) => Promise<unknown>, status = 200) =>
  asyncHandler(async (req: Request, res: Response) => sendSuccess(res, (await fn(req)) ?? null, status));

const P = PERMISSIONS;

export const workflowRoutes = Router();
workflowRoutes.use(authenticate);
workflowRoutes.get("/", requirePermission(P.WORKFLOW_VIEW), handle(() => workflowService.list()));
workflowRoutes.post("/", requirePermission(P.WORKFLOW_CREATE), validate(createWorkflowSchema), handle((req) => workflowService.create(req.body, who(req)), 201));
workflowRoutes.get("/versions/:versionId", requirePermission(P.WORKFLOW_VIEW), handle((req) => workflowService.getVersion(req.params.versionId)));
workflowRoutes.put("/versions/:versionId", requirePermission(P.WORKFLOW_UPDATE), validate(definitionSchema), handle((req) => workflowService.saveDraft(req.params.versionId, req.body, who(req))));
workflowRoutes.delete("/versions/:versionId", requirePermission(P.WORKFLOW_DELETE_DRAFT), handle((req) => workflowService.deleteDraft(req.params.versionId, who(req))));
workflowRoutes.post("/versions/:versionId/validate", requirePermission(P.WORKFLOW_VALIDATE), handle((req) => workflowService.validate(req.params.versionId)));
workflowRoutes.post("/versions/:versionId/publish", requirePermission(P.WORKFLOW_PUBLISH), handle((req) => workflowService.publish(req.params.versionId, who(req))));
workflowRoutes.get("/:id", requirePermission(P.WORKFLOW_VIEW), handle((req) => workflowService.get(req.params.id)));
workflowRoutes.put("/:id", requirePermission(P.WORKFLOW_UPDATE), validate(updateWorkflowSchema), handle((req) => workflowService.update(req.params.id, req.body, who(req))));
workflowRoutes.post("/:id/versions", requirePermission(P.WORKFLOW_UPDATE), handle((req) => workflowService.createDraft(req.params.id, who(req)), 201));
workflowRoutes.post("/:id/activate", requirePermission(P.WORKFLOW_ACTIVATE), handle((req) => workflowService.setStatus(req.params.id, "active", who(req))));
workflowRoutes.post("/:id/deactivate", requirePermission(P.WORKFLOW_DEACTIVATE), handle((req) => workflowService.setStatus(req.params.id, "inactive", who(req))));
workflowRoutes.post("/:id/archive", requirePermission(P.WORKFLOW_ARCHIVE), handle((req) => workflowService.setStatus(req.params.id, "archived", who(req))));

const auditAutoClose = (req: Request) =>
  auditLogService.record({ actor: who(req), action: AUDIT_ACTIONS.AUTO_CLOSE_CHANGED, entityType: "AutoCloseSetting", entityId: req.body.customerId ?? req.params.customerId ?? null, newValue: req.body, context: auditContextFrom(req) });

export const autoCloseRoutes = Router();
autoCloseRoutes.use(authenticate);
autoCloseRoutes.get("/", requirePermission(P.WORKFLOW_VIEW), handle(() => autoCloseService.list()));
autoCloseRoutes.put(
  "/",
  requirePermission(P.WORKFLOW_UPDATE),
  validate(autoCloseSchema),
  handle(async (req) => {
    const saved = await autoCloseService.save(req.body, who(req).id);
    await auditAutoClose(req);
    return saved;
  }),
);
autoCloseRoutes.delete(
  "/:customerId",
  requirePermission(P.WORKFLOW_UPDATE),
  handle(async (req) => {
    await autoCloseService.removeCustomerSetting(req.params.customerId);
    await auditAutoClose(req);
  }),
);
