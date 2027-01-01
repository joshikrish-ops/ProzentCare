import "./rules.engine";
import { Request, Response, Router } from "express";
import { z } from "zod";
import { PERMISSIONS } from "../../constants/permissions";
import { authenticate } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import { AppError } from "../../utils/AppError";
import { sendSuccess } from "../../utils/apiResponse";
import { asyncHandler } from "../../utils/asyncHandler";
import { auditActorFrom, auditContextFrom, auditLogService } from "../audit/auditLog.service";
import { AUDIT_ACTIONS } from "../audit/auditLog.types";
import { formSchema, fieldSchema } from "../forms/forms.validation";
import { formsService } from "../forms/forms.service";
import { monitoringService } from "../monitoring/monitoring.service";
import { priorityMatrixService } from "../priority-matrix/priorityMatrix.service";
import { businessRulesService } from "./rules.service";
import { businessRuleSchema } from "./rules.validation";

const P = PERMISSIONS;
const handle = (fn: (req: Request) => Promise<unknown>, status = 200) =>
  asyncHandler(async (req: Request, res: Response) => sendSuccess(res, (await fn(req)) ?? null, status));
const query = (req: Request, key: string) => (typeof req.query[key] === "string" && req.query[key] ? (req.query[key] as string) : undefined);

/** Records the change after it succeeds. */
const audited = (entityType: string, fn: (req: Request) => Promise<unknown>, status = 200) =>
  handle(async (req) => {
    const result = await fn(req);
    const entityId = (result as { id?: string } | undefined)?.id ?? req.params.id ?? null;
    await auditLogService.record({ actor: auditActorFrom(req)!, action: AUDIT_ACTIONS.PHASE3_CONFIG_CHANGED, entityType, entityId, newValue: req.body, context: auditContextFrom(req) });
    return result;
  }, status);

function scoped(router: Router): Router {
  router.use(authenticate);
  return router;
}

export const businessRuleRoutes = scoped(Router());
businessRuleRoutes.get("/", requirePermission(P.BUSINESS_RULE_VIEW), handle(() => businessRulesService.list()));
businessRuleRoutes.get("/:id", requirePermission(P.BUSINESS_RULE_VIEW), handle((req) => businessRulesService.get(req.params.id)));
businessRuleRoutes.post("/", requirePermission(P.BUSINESS_RULE_CREATE), validate(businessRuleSchema), audited("BusinessRule", (req) => businessRulesService.save(null, req.body, req.user!.id), 201));
businessRuleRoutes.put("/:id", requirePermission(P.BUSINESS_RULE_UPDATE), validate(businessRuleSchema), audited("BusinessRule", (req) => businessRulesService.save(req.params.id, req.body, req.user!.id)));
businessRuleRoutes.post("/:id/validate", requirePermission(P.BUSINESS_RULE_VIEW), handle((req) => businessRulesService.validate(req.params.id)));
businessRuleRoutes.post("/:id/activate", requirePermission(P.BUSINESS_RULE_ACTIVATE), audited("BusinessRule", (req) => businessRulesService.setActive(req.params.id, true)));
businessRuleRoutes.post("/:id/deactivate", requirePermission(P.BUSINESS_RULE_DEACTIVATE), audited("BusinessRule", (req) => businessRulesService.setActive(req.params.id, false)));

export const customFieldRoutes = scoped(Router());
customFieldRoutes.get("/", requirePermission(P.FORM_VIEW), handle(() => formsService.listFields()));
customFieldRoutes.post("/", requirePermission(P.FORM_CREATE), validate(fieldSchema), audited("CustomField", (req) => formsService.saveField(null, req.body), 201));
customFieldRoutes.put("/:id", requirePermission(P.FORM_UPDATE), validate(fieldSchema), audited("CustomField", (req) => formsService.saveField(req.params.id, req.body)));

const scopeSchema = z.object({
  context: z.enum(["CREATE", "UPDATE", "TRANSITION", "CLOSURE"]),
  customerId: z.string().uuid(),
  applicationId: z.string().uuid(),
  ticketTypeId: z.string().uuid(),
  categoryId: z.string().uuid().optional(),
});

export const ticketFormRoutes = scoped(Router());
// What a ticket screen renders: needs only ticket access, not form administration.
ticketFormRoutes.get(
  "/resolve",
  requirePermission(P.TICKET_VIEW),
  handle(async (req) => {
    const parsed = scopeSchema.safeParse(req.query);
    if (!parsed.success) throw AppError.badRequest("VALIDATION_ERROR", "Give the context, customer, application and ticket type");
    const { context, ...scope } = parsed.data;
    return { form: await formsService.render(context, scope, false), priorityMatrixEnabled: (await priorityMatrixService.effective(scope.customerId)).enabled };
  }),
);
ticketFormRoutes.get("/", requirePermission(P.FORM_VIEW), handle(() => formsService.list()));
ticketFormRoutes.get("/:id", requirePermission(P.FORM_VIEW), handle((req) => formsService.get(req.params.id)));
ticketFormRoutes.get("/:id/versions", requirePermission(P.FORM_VIEW), handle((req) => formsService.versions(req.params.id)));
ticketFormRoutes.post("/", requirePermission(P.FORM_CREATE), validate(formSchema), audited("TicketForm", (req) => formsService.save(null, req.body), 201));
ticketFormRoutes.put("/:id", requirePermission(P.FORM_UPDATE), validate(formSchema), audited("TicketForm", (req) => formsService.save(req.params.id, req.body)));
ticketFormRoutes.post("/:id/validate", requirePermission(P.FORM_VIEW), handle((req) => formsService.validateForm(req.params.id)));
ticketFormRoutes.post("/:id/publish", requirePermission(P.FORM_PUBLISH), audited("TicketForm", (req) => formsService.publish(req.params.id)));

const cell = z.object({ HIGH: z.string(), MEDIUM: z.string(), LOW: z.string() });
const matrixSchema = z.object({ body: z.object({ customerId: z.string().uuid().nullable(), enabled: z.boolean(), mapping: z.object({ HIGH: cell, MEDIUM: cell, LOW: cell }) }) });

export const priorityMatrixRoutes = scoped(Router());
priorityMatrixRoutes.get("/", requirePermission(P.PRIORITY_MATRIX_MANAGE), handle(() => priorityMatrixService.list()));
priorityMatrixRoutes.put("/", requirePermission(P.PRIORITY_MATRIX_MANAGE), validate(matrixSchema), audited("PriorityMatrix", (req) => priorityMatrixService.save(req.body)));
priorityMatrixRoutes.delete("/:id", requirePermission(P.PRIORITY_MATRIX_MANAGE), audited("PriorityMatrix", (req) => priorityMatrixService.removeCustomer(req.params.id)));

const days = (req: Request, fallback: number) => Math.min(365, Math.max(1, Number(query(req, "days")) || fallback));
export const monitoringRoutes = Router();
monitoringRoutes.get("/dashboard/workflow", authenticate, requirePermission(P.WORKFLOW_EXECUTION_VIEW), handle((req) => monitoringService.dashboard(query(req, "customerId"), days(req, 7))));
monitoringRoutes.get("/reports/workflow", authenticate, requirePermission(P.WORKFLOW_EXECUTION_VIEW), handle((req) => monitoringService.workflowReport(query(req, "customerId"), days(req, 30))));
monitoringRoutes.get("/reports/approvals", authenticate, requirePermission(P.WORKFLOW_EXECUTION_VIEW), handle(async (req) => (await monitoringService.workflowReport(query(req, "customerId"), days(req, 30))).approvals));
monitoringRoutes.get(
  "/workflow-executions",
  authenticate,
  requirePermission(P.WORKFLOW_EXECUTION_VIEW),
  handle((req) => {
    const customerId = query(req, "customerId");
    if (!customerId) throw AppError.badRequest("CUSTOMER_REQUIRED", "Choose a customer");
    return monitoringService.executions(customerId, query(req, "result"));
  }),
);
monitoringRoutes.post(
  "/workflow-executions/:id/retry",
  authenticate,
  requirePermission(P.WORKFLOW_EXECUTION_VIEW, P.BUSINESS_RULE_UPDATE),
  handle((req) => monitoringService.retry(String(req.body.customerId ?? ""), req.params.id)),
);

