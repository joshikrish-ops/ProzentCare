import { Router } from "express";
import { applicationModulesController } from "./application-modules.controller";
import { requirePermission } from "../../middleware/permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import { createApplicationModuleSchema, updateApplicationModuleSchema } from "./application-modules.validation";
import { PERMISSIONS } from "../../constants/permissions";

/**
 * Mounted at `/applications/:applicationId/modules` by applications.routes
 * (mirrors Customers -> Customer Users' nesting from Sprint 3) —
 * `mergeParams: true` is what makes `req.params.applicationId` visible
 * here. `authenticate` is already applied by the parent router; PRD
 * §26.4 treats "Manage Modules" as a function of Application Management
 * itself, not a separately permissioned resource, so it's gated by the
 * same APPLICATION_VIEW/APPLICATION_UPDATE permissions as the parent
 * application, not a new APPLICATION_MODULE_* set.
 */
const router = Router({ mergeParams: true });

router.get("/", requirePermission(PERMISSIONS.APPLICATION_VIEW), applicationModulesController.list);
router.get("/:id", requirePermission(PERMISSIONS.APPLICATION_VIEW), applicationModulesController.getById);
router.post(
  "/",
  requirePermission(PERMISSIONS.APPLICATION_UPDATE),
  validate(createApplicationModuleSchema),
  applicationModulesController.create,
);
router.put(
  "/:id",
  requirePermission(PERMISSIONS.APPLICATION_UPDATE),
  validate(updateApplicationModuleSchema),
  applicationModulesController.update,
);
router.delete("/:id", requirePermission(PERMISSIONS.APPLICATION_UPDATE), applicationModulesController.remove);

export default router;
