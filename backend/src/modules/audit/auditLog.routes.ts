import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import { PERMISSIONS } from "../../constants/permissions";
import { auditLogController } from "./auditLog.controller";

/**
 * PRD §33's Audit Viewer — vendor-side only (this table has no tenant
 * scope to authenticate against; see `entities/master/AuditLog.ts`).
 * `AUDIT_VIEW` gates seeing the log at all; `REPORT_EXPORT` (already used
 * by `modules/reports`) gates the CSV download specifically, mirroring
 * this codebase's existing "view" vs. "export" split rather than
 * introducing a separate `AUDIT_EXPORT` permission for one extra route.
 */
const router = Router();

router.use(authenticate);
router.get("/", requirePermission(PERMISSIONS.AUDIT_VIEW), auditLogController.list);
router.get("/export", requirePermission(PERMISSIONS.REPORT_EXPORT), auditLogController.export);

export default router;
