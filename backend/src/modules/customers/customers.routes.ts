import { Router } from "express";
import { customersController } from "./customers.controller";
import { authenticate } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import { createCustomerSchema, updateCustomerSchema, updateCustomerStatusSchema } from "./customers.validation";
import { PERMISSIONS } from "../../constants/permissions";
import customerUsersRoutes from "../customer-users/customer-users.routes";

const router = Router();

// auth -> (tenant, on the nested /users routes only) -> permission.
router.use(authenticate);

router.get("/", requirePermission(PERMISSIONS.CUSTOMER_VIEW), customersController.list);
router.get("/:id", requirePermission(PERMISSIONS.CUSTOMER_VIEW), customersController.getById);
router.post(
  "/",
  requirePermission(PERMISSIONS.CUSTOMER_CREATE),
  validate(createCustomerSchema),
  customersController.create,
);
router.put(
  "/:id",
  requirePermission(PERMISSIONS.CUSTOMER_UPDATE),
  validate(updateCustomerSchema),
  customersController.update,
);
router.patch(
  "/:id/status",
  requirePermission(PERMISSIONS.CUSTOMER_UPDATE),
  validate(updateCustomerStatusSchema),
  customersController.updateStatus,
);
router.delete("/:id", requirePermission(PERMISSIONS.CUSTOMER_DELETE), customersController.remove);

// Nested tenant-scoped resource — the `tenant` middleware only runs here,
// not on the plain /customers routes above, since those operate on the
// master store's own `customers` table and never touch tenant data.
router.use("/:customerId/users", resolveTenant, customerUsersRoutes);

export default router;
