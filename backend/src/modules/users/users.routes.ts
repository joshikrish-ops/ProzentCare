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
// PRD gap-fix (§9) — re-send the account-setup email for a still-"pending" user.
router.post("/:id/resend-invite", requirePermission(PERMISSIONS.USER_UPDATE), usersController.resendInvite);
// Round-2 gap-fix (§26.3 "Reset Password") — force a reset-password email for an already-active user.
router.post("/:id/reset-password", requirePermission(PERMISSIONS.USER_UPDATE), usersController.adminResetPassword);
router.put("/:id", requirePermission(PERMISSIONS.USER_UPDATE), validate(updateUserSchema), usersController.update);
router.patch(
  "/:id/status",
  requirePermission(PERMISSIONS.USER_UPDATE),
  validate(updateUserStatusSchema),
  usersController.updateStatus,
);
router.delete("/:id", requirePermission(PERMISSIONS.USER_DELETE), usersController.remove);

export default router;
