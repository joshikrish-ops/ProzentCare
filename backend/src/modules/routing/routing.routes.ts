import "./routing.service";
import { Request, Response, Router } from "express";
import { PERMISSIONS } from "../../constants/permissions";
import { authenticate } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import { sendSuccess } from "../../utils/apiResponse";
import { asyncHandler } from "../../utils/asyncHandler";
import { auditActorFrom, auditContextFrom, auditLogService } from "../audit/auditLog.service";
import { AUDIT_ACTIONS } from "../audit/auditLog.types";
import { routingService } from "./routing.service";
import { routingSettingsSchema, ruleSchema } from "./routing.validation";

const P = PERMISSIONS;
const handle = (fn: (req: Request) => Promise<unknown>, status = 200) =>
  asyncHandler(async (req: Request, res: Response) => sendSuccess(res, (await fn(req)) ?? null, status));
const audit = (req: Request, entityId: string | null, newValue: unknown) =>
  auditLogService.record({ actor: auditActorFrom(req)!, action: AUDIT_ACTIONS.PHASE3_CONFIG_CHANGED, entityType: "RoutingRule", entityId, newValue, context: auditContextFrom(req) });

const router = Router();
router.use(authenticate);
router.get("/", requirePermission(P.BUSINESS_RULE_VIEW), handle(() => routingService.list()));
router.get("/settings", requirePermission(P.BUSINESS_RULE_VIEW), handle(() => routingService.getSettings()));
router.put(
  "/settings",
  requirePermission(P.BUSINESS_RULE_UPDATE),
  validate(routingSettingsSchema),
  handle(async (req) => {
    const saved = await routingService.saveSettings(req.body);
    await audit(req, null, req.body);
    return saved;
  }),
);
const save = (create: boolean) =>
  handle(async (req) => {
    const saved = await routingService.save(create ? null : req.params.id, req.body);
    await audit(req, saved.id, req.body);
    return saved;
  }, create ? 201 : 200);
router.post("/", requirePermission(P.BUSINESS_RULE_CREATE), validate(ruleSchema), save(true));
router.put("/:id", requirePermission(P.BUSINESS_RULE_UPDATE), validate(ruleSchema), save(false));
router.delete(
  "/:id",
  requirePermission(P.BUSINESS_RULE_UPDATE),
  handle(async (req) => {
    await routingService.remove(req.params.id);
    await audit(req, req.params.id, { removed: true });
  }),
);
export default router;
