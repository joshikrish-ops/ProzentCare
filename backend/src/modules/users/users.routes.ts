import { Router } from "express";
import { usersController } from "./users.controller";
import { authenticate } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import { createUserSchema, updateUserSchema, updateUserStatusSchema } from "./users.validation";
import { PERMISSIONS } from "../../constants/permissions";

const router = Router();

// auth -> (tenant, once Sprint 3 lands) -> permission, on every route.
router.use(authenticate);

router.get("/", requirePermission(PERMISSIONS.USER_VIEW), usersController.list);
router.get("/:id", requirePermission(PERMISSIONS.USER_VIEW), usersController.getById);
router.post("/", requirePermission(PERMISSIONS.USER_CREATE), validate(createUserSchema), usersController.create);
router.put("/:id", requirePermission(PERMISSIONS.USER_UPDATE), validate(updateUserSchema), usersController.update);
router.patch(
  "/:id/status",
  requirePermission(PERMISSIONS.USER_UPDATE),
  validate(updateUserStatusSchema),
  usersController.updateStatus,
);
router.delete("/:id", requirePermission(PERMISSIONS.USER_DELETE), usersController.remove);

export default router;
