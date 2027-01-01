import { Router } from "express";
import { portalUsersController } from "./portal-users.controller";
import { authenticateTenant } from "../../middleware/tenantAuth.middleware";
import { requireTenantRole } from "../../middleware/tenantRole.middleware";
import { validate } from "../../middleware/validate.middleware";
import {
  createTenantUserSchema,
  updateTenantUserSchema,
  updateTenantUserStatusSchema,
} from "../customer-users/customer-users.validation";

/**
 * Round-3 gap-fix (customer-portal self-service user management) — PRD
 * §3.2/§4's "Manage Users" grant for a Customer Administrator, mounted at
 * the top level (like `/tickets`) rather than nested under
 * `/customers/:customerId`, since the customer is resolved from the tenant
 * JWT (`authenticateTenant`), not a URL param — same reasoning
 * tickets.routes.ts's own doc comment gives. Every route requires the
 * `customer_admin` role; a plain Customer User gets a 403 from
 * `requireTenantRole`, matching the PRD matrix's "-" for that row/role.
 * Validation schemas are the exact same ones customer-users.routes.ts (the
 * vendor-run equivalent) uses, so the two surfaces can never drift apart on
 * what a valid create/update payload looks like.
 */
const router = Router();
router.use(authenticateTenant, requireTenantRole("customer_admin"));

router.get("/", portalUsersController.list);
router.get("/:id", portalUsersController.getById);
router.post("/", validate(createTenantUserSchema), portalUsersController.create);
router.put("/:id", validate(updateTenantUserSchema), portalUsersController.update);
router.patch("/:id/status", validate(updateTenantUserStatusSchema), portalUsersController.updateStatus);
router.post("/:id/reset-password", portalUsersController.resetPassword);
router.post("/:id/resend-invite", portalUsersController.resendInvite);
router.delete("/:id", portalUsersController.remove);

export default router;
