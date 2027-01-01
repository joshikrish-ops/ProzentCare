import { Router } from "express";
import { applicationsController } from "./applications.controller";
import { authenticate } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import { createApplicationSchema, updateApplicationSchema, updateApplicationStatusSchema } from "./applications.validation";
import { PERMISSIONS } from "../../constants/permissions";
import applicationModulesRoutes from "../application-modules/application-modules.routes";

const router = Router();
router.use(authenticate);

router.get("/", requirePermission(PERMISSIONS.APPLICATION_VIEW), applicationsController.list);
router.get("/:id", requirePermission(PERMISSIONS.APPLICATION_VIEW), applicationsController.getById);
router.post("/", requirePermission(PERMISSIONS.APPLICATION_CREATE), validate(createApplicationSchema), applicationsController.create);
router.put("/:id", requirePermission(PERMISSIONS.APPLICATION_UPDATE), validate(updateApplicationSchema), applicationsController.update);
router.patch(
  "/:id/status",
  requirePermission(PERMISSIONS.APPLICATION_UPDATE),
  validate(updateApplicationStatusSchema),
  applicationsController.updateStatus,
);
router.delete("/:id", requirePermission(PERMISSIONS.APPLICATION_DELETE), applicationsController.remove);

// "Manage Modules" (PRD §26.4) nested under its application, same pattern
// as Customers -> Customer Users in Sprint 3.
router.use("/:applicationId/modules", applicationModulesRoutes);

export default router;
