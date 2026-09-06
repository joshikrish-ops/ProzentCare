import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { authenticate } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import { PERMISSIONS } from "../../constants/permissions";
import { AppDataSource } from "../../database/data-source";
import { Role } from "../../entities/master/Role";
import { Permission } from "../../entities/master/Permission";

const router = Router();
router.use(authenticate);

/**
 * Read-only in Phase 1's first cut: enough for a "create user" form to
 * populate a role dropdown, and for an admin screen to see what a role
 * grants. Full role/permission management (create/edit roles, assign
 * permissions) is Sprint 4-adjacent configuration work, not needed for
 * Sprint 2's auth flow to work end to end.
 */
router.get(
  "/",
  requirePermission(PERMISSIONS.USER_VIEW),
  asyncHandler(async (_req, res) => {
    const roles = await AppDataSource.getRepository(Role).find({ order: { name: "ASC" } });
    sendSuccess(res, roles);
  }),
);

router.get(
  "/permissions",
  requirePermission(PERMISSIONS.ADMIN_ACCESS),
  asyncHandler(async (_req, res) => {
    const permissions = await AppDataSource.getRepository(Permission).find({ order: { module: "ASC", action: "ASC" } });
    sendSuccess(res, permissions);
  }),
);

export default router;
