import { Router } from "express";
import { dashboardsController } from "./dashboards.controller";
import { authenticate } from "../../middleware/auth.middleware";
import { authenticateTenant } from "../../middleware/tenantAuth.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import { PERMISSIONS } from "../../constants/permissions";

/**
 * PRD §29/§30/§26.1 — Sprint 7. Three independent dashboards, three
 * independent auth chains, mirroring exactly how their own data is scoped
 * (development plan §2's Sprint 7 "Added" note):
 *  - `/dashboards/customer` — customer-portal tenant auth (same
 *    `authenticateTenant` as modules/tickets/tickets.routes.ts), queries
 *    the caller's own tenant store directly.
 *  - `/dashboards/support` — vendor auth + `TICKET_VIEW` (same permission
 *    the Ticket Queue itself is gated by — Support Manager/Engineer/
 *    Read-Only User/Super Administrator all have it), queries the
 *    master-store cross-customer support ticket index.
 *  - `/dashboards/admin` — vendor auth + `ADMIN_ACCESS` (PRD §26's
 *    Administration Screens; only Super Administrator has this by
 *    default, same permission modules/roles/roles.routes.ts already
 *    gates on), a whole-platform snapshot with no tenant/customer scope
 *    at all.
 */
const router = Router();

router.get("/customer", authenticateTenant, dashboardsController.customer);
router.get("/support", authenticate, requirePermission(PERMISSIONS.TICKET_VIEW), dashboardsController.support);
router.get("/admin", authenticate, requirePermission(PERMISSIONS.ADMIN_ACCESS), dashboardsController.admin);

export default router;
