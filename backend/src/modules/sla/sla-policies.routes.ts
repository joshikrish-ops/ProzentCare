import { Router } from "express";
import { slaPoliciesController } from "./sla-policies.controller";
import { authenticate } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import { createSlaPolicySchema, createSlaPolicyVersionSchema, updateSlaPolicySchema } from "./sla-policies.validation";
import { PERMISSIONS } from "../../constants/permissions";

/**
 * Phase 2 PRD — mounted at `/sla/policies` (routes/index.ts). Versioning
 * is a nested sub-resource (`/sla/policies/:id/versions`) gated by
 * `SLA_UPDATE` — creating a new version is a configuration change to the
 * policy, not a distinct permission the way activate/deactivate are (those
 * get their own `SLA_ACTIVATE`/`SLA_DEACTIVATE` codes per development plan
 * §1.6, since "turn this policy on" is a materially different, higher-
 * stakes action than editing its identity/scope or adding a version).
 */
const router = Router();
router.use(authenticate);

router.get("/", requirePermission(PERMISSIONS.SLA_VIEW), slaPoliciesController.list);
router.get("/:id", requirePermission(PERMISSIONS.SLA_VIEW), slaPoliciesController.getById);
router.post("/", requirePermission(PERMISSIONS.SLA_CREATE), validate(createSlaPolicySchema), slaPoliciesController.create);
router.put("/:id", requirePermission(PERMISSIONS.SLA_UPDATE), validate(updateSlaPolicySchema), slaPoliciesController.update);
router.delete("/:id", requirePermission(PERMISSIONS.SLA_DELETE), slaPoliciesController.remove);

router.put("/:id/activate", requirePermission(PERMISSIONS.SLA_ACTIVATE), slaPoliciesController.activate);
router.put("/:id/deactivate", requirePermission(PERMISSIONS.SLA_DEACTIVATE), slaPoliciesController.deactivate);

router.get("/:id/versions", requirePermission(PERMISSIONS.SLA_VIEW), slaPoliciesController.listVersions);
router.post(
  "/:id/versions",
  requirePermission(PERMISSIONS.SLA_UPDATE),
  validate(createSlaPolicyVersionSchema),
  slaPoliciesController.createVersion,
);

export default router;
