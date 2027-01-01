import { Router } from "express";
import { customerUsersController } from "./customer-users.controller";
import { requirePermission } from "../../middleware/permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import { createTenantUserSchema, updateTenantUserSchema, updateTenantUserStatusSchema } from "./customer-users.validation";
import { PERMISSIONS } from "../../constants/permissions";

// mergeParams: this router is mounted at "/customers/:customerId/users" by
// customers.routes.ts, and needs :customerId even though it isn't used
// directly here (middleware/tenant.middleware.ts, mounted alongside this
// router by the parent, is what reads it).
const router = Router({ mergeParams: true });

router.get("/", requirePermission(PERMISSIONS.CUSTOMER_USER_VIEW), customerUsersController.list);
router.get("/:id", requirePermission(PERMISSIONS.CUSTOMER_USER_VIEW), customerUsersController.getById);
router.post(
  "/",
  requirePermission(PERMISSIONS.CUSTOMER_USER_CREATE),
  validate(createTenantUserSchema),
  customerUsersController.create,
);
router.put(
  "/:id",
  requirePermission(PERMISSIONS.CUSTOMER_USER_UPDATE),
  validate(updateTenantUserSchema),
  customerUsersController.update,
);
router.patch(
  "/:id/status",
  requirePermission(PERMISSIONS.CUSTOMER_USER_UPDATE),
  validate(updateTenantUserStatusSchema),
  customerUsersController.updateStatus,
);
// Round-2 gap-fix (§26.3 "Reset Password") — force a reset-password email for an already-active customer user.
router.post(
  "/:id/reset-password",
  requirePermission(PERMISSIONS.CUSTOMER_USER_UPDATE),
  customerUsersController.adminResetPassword,
);
// Round-3 gap-fix — re-send the account-setup email for a still-"pending" customer user.
router.post(
  "/:id/resend-invite",
  requirePermission(PERMISSIONS.CUSTOMER_USER_UPDATE),
  customerUsersController.resendInvite,
);
router.delete("/:id", requirePermission(PERMISSIONS.CUSTOMER_USER_DELETE), customerUsersController.remove);

export default router;
