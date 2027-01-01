import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import { PERMISSIONS } from "../../constants/permissions";
import { reportsSlaController } from "./reports-sla.controller";

/**
 * Sprint 27 (Reports) — the `reports/sla/*` family (development plan §2's
 * own Sprint 27 scope line). Mounted at `/reports/sla`, a sibling of
 * (not nested inside) `reports.routes.ts`'s own `/reports` mount, and
 * registered before it in `routes/index.ts`, so this module's own
 * `SLA_REPORT_VIEW` gate applies instead of the Phase 1 reports' blanket
 * `REPORT_VIEW` — the two report families are gated by different,
 * already-seeded-since-Sprint-19 permissions on purpose (development plan
 * §1.6: `SLA_REPORT_VIEW` is granted to Support Manager and Read-Only User,
 * but deliberately withheld from Support Engineer, unlike `REPORT_VIEW`
 * which Support Engineer does have). `REPORT_EXPORT` (existing, Phase 1)
 * still gates the CSV download specifically, independent of view, same
 * granular-permission convention every other export in this app follows.
 */
const router = Router();

router.use(authenticate, requirePermission(PERMISSIONS.SLA_REPORT_VIEW));
router.get("/compliance-by-customer", reportsSlaController.complianceByCustomer);
router.get("/compliance-by-priority", reportsSlaController.complianceByPriority);
router.get("/breach", reportsSlaController.breach);
router.get("/escalation", reportsSlaController.escalation);
router.get("/table/:reportKey", reportsSlaController.table);
router.get("/table/:reportKey/export", requirePermission(PERMISSIONS.REPORT_EXPORT), reportsSlaController.tableExport);
router.get("/:reportKey/export", requirePermission(PERMISSIONS.REPORT_EXPORT), reportsSlaController.export);

export default router;
