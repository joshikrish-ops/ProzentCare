import { Router } from "express";
import { supportGroupsController } from "./support-groups.controller";
import { authenticate } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import { addSupportGroupMemberSchema, createSupportGroupSchema, updateSupportGroupSchema } from "./support-groups.validation";
import { PERMISSIONS } from "../../constants/permissions";

/**
 * Phase 2 PRD — mounted at `/support-groups` (routes/index.ts). Membership
 * is nested under its group (`/support-groups/:id/members`) rather than a
 * separate top-level resource, same "sub-resource of its owner" shape as
 * Applications -> Modules — gated by `SUPPORT_GROUP_UPDATE` (managing who's
 * on a team is an update to that team), not a new permission set.
 */
const router = Router();
router.use(authenticate);

router.get("/", requirePermission(PERMISSIONS.SUPPORT_GROUP_VIEW), supportGroupsController.list);
// Registered before "/:id" — otherwise Express would match "assignable-users"
// as an :id param on the route below.
router.get("/assignable-users", requirePermission(PERMISSIONS.SUPPORT_GROUP_UPDATE), supportGroupsController.listAssignableUsers);
router.get("/:id", requirePermission(PERMISSIONS.SUPPORT_GROUP_VIEW), supportGroupsController.getById);
router.post(
  "/",
  requirePermission(PERMISSIONS.SUPPORT_GROUP_CREATE),
  validate(createSupportGroupSchema),
  supportGroupsController.create,
);
router.put(
  "/:id",
  requirePermission(PERMISSIONS.SUPPORT_GROUP_UPDATE),
  validate(updateSupportGroupSchema),
  supportGroupsController.update,
);
router.delete("/:id", requirePermission(PERMISSIONS.SUPPORT_GROUP_DELETE), supportGroupsController.remove);

router.post(
  "/:id/members",
  requirePermission(PERMISSIONS.SUPPORT_GROUP_UPDATE),
  validate(addSupportGroupMemberSchema),
  supportGroupsController.addMember,
);
router.delete("/:id/members/:memberId", requirePermission(PERMISSIONS.SUPPORT_GROUP_UPDATE), supportGroupsController.removeMember);

export default router;
