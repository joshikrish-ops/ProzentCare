import { Router } from "express";
import { authenticateTenant } from "../../middleware/tenantAuth.middleware";
import { portalReportsController } from "./portal-reports.controller";

/**
 * Round-3 gap-fix (finding #2, Sprint 17) — PRD §4's Role/Permission Matrix
 * grants "View Reports" to both tenant roles (Customer Admin ✓, Customer
 * User "Limited"), so this router is gated by `authenticateTenant` only —
 * deliberately no `requireTenantRole("customer_admin")` (unlike
 * `portal-users.routes.ts`, which IS admin-only). The "Limited" scoping for
 * Customer User is enforced inside the controller (`scopeFor()`), not at
 * the route layer.
 */
const router = Router();

router.use(authenticateTenant);

router.get("/ticket-summary", portalReportsController.ticketSummary);
router.get("/application", portalReportsController.application);
router.get("/priority", portalReportsController.priority);
router.get("/severity", portalReportsController.severity);
router.get("/aging", portalReportsController.aging);

export default router;
