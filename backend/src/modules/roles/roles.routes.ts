import { Router } from "express";
import { rolesController } from "./roles.controller";
import { authenticate } from "../../middleware/auth.middleware";
import { requirePermission, requireAnyPermission } from "../../middleware/permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import { createRoleSchema, updateRoleSchema, updateRolePermissionsSchema } from "./roles.validation";
import { PERMISSIONS } from "../../constants/permissions";

/**
 * Read-only in Phase 1's first cut ("enough for a 'create user' form to
 * populate a role dropdown"); this is the write side that was always
 * deferred as "Sprint 4-adjacent configuration work" and never actually
 * scheduled — the Role & Permission Management gap-fix.
 *
 * `GET /` and `GET /permissions` keep the exact permission gates they
 * already had (`USER_VIEW`/`ADMIN_ACCESS`) as one alternative, so nothing
 * that already calls them (UsersPage.tsx's role dropdown) needs a new grant
 * — `ROLE_VIEW` is accepted as the other alternative for the new admin
 * screen. `GET /permissions` is registered before `GET /:id` so Express
 * doesn't try to match "permissions" as a role id.
 */
const router = Router();
router.use(authenticate);

router.get("/", requireAnyPermission(PERMISSIONS.USER_VIEW, PERMISSIONS.ROLE_VIEW), rolesController.list);
router.get(
  "/permissions",
  requireAnyPermission(PERMISSIONS.ADMIN_ACCESS, PERMISSIONS.ROLE_VIEW),
  rolesController.listPermissions,
);
router.get("/:id", requirePermission(PERMISSIONS.ROLE_VIEW), rolesController.getById);
router.post("/", requirePermission(PERMISSIONS.ROLE_CREATE), validate(createRoleSchema), rolesController.create);
router.put("/:id", requirePermission(PERMISSIONS.ROLE_UPDATE), validate(updateRoleSchema), rolesController.update);
router.put(
  "/:id/permissions",
  requirePermission(PERMISSIONS.ROLE_UPDATE),
  validate(updateRolePermissionsSchema),
  rolesController.updatePermissions,
);
router.delete("/:id", requirePermission(PERMISSIONS.ROLE_DELETE), rolesController.remove);

export default router;
