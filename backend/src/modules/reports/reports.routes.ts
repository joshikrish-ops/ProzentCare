import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import { PERMISSIONS } from "../../constants/permissions";
import { reportsController } from "./reports.controller";

/**
 * PRD §31's seven Phase 1 reports — vendor-side only (every report reads
 * the master-store cross-customer index; there is no per-customer
 * "Reports" screen in the PRD — a customer's own numbers are already the
 * Customer Dashboard, Sprint 7). `REPORT_VIEW` already gates viewing on
 * both the Ticket Queue's own reporting-adjacent surfaces and the Sprint 7
 * dashboards; `REPORT_EXPORT` (already seeded and role-assigned since
 * Sprint 2 — see `seedRolesAndPermissions.ts`) gates the CSV download
 * specifically, independent of view, per this codebase's existing
 * granular-permission convention.
 */
const router = Router();

router.use(authenticate, requirePermission(PERMISSIONS.REPORT_VIEW));
router.get("/ticket-summary", reportsController.ticketSummary);
router.get("/customer", reportsController.customer);
router.get("/application", reportsController.application);
router.get("/priority", reportsController.priority);
router.get("/severity", reportsController.severity);
router.get("/engineer", reportsController.engineer);
router.get("/aging", reportsController.aging);
router.get("/:reportKey/export", requirePermission(PERMISSIONS.REPORT_EXPORT), reportsController.export);

export default router;
