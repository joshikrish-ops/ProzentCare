import { Router } from "express";
import { escalationRulesController } from "./escalation-rules.controller";
import { authenticate } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import { createEscalationRuleSchema, updateEscalationRuleSchema } from "./escalation-rules.validation";
import { PERMISSIONS } from "../../constants/permissions";

/** Phase 2 PRD — mounted at `/escalation/rules` (routes/index.ts). CRUD only in Sprint 19; evaluation is Sprint 25. */
const router = Router();
router.use(authenticate);

router.get("/", requirePermission(PERMISSIONS.ESCALATION_VIEW), escalationRulesController.list);
router.get("/:id", requirePermission(PERMISSIONS.ESCALATION_VIEW), escalationRulesController.getById);
router.post(
  "/",
  requirePermission(PERMISSIONS.ESCALATION_CREATE),
  validate(createEscalationRuleSchema),
  escalationRulesController.create,
);
router.put(
  "/:id",
  requirePermission(PERMISSIONS.ESCALATION_UPDATE),
  validate(updateEscalationRuleSchema),
  escalationRulesController.update,
);
router.delete("/:id", requirePermission(PERMISSIONS.ESCALATION_DELETE), escalationRulesController.remove);

export default router;
