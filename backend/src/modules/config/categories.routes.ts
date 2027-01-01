import { Router } from "express";
import { categoriesController } from "./categories.controller";
import { authenticate } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import { createCategorySchema, updateCategorySchema } from "./categories.validation";
import { PERMISSIONS } from "../../constants/permissions";

/**
 * Categories don't go through the generic `referenceData.ts` factory
 * (unlike ticket-types/priorities/severities/statuses) — they carry an
 * optional relation to an Application and a uniqueness rule scoped by that
 * relation (see categories.repository.ts's `findByNameInScope`), which the
 * factory's flat single-field uniqueness check doesn't model. Everything
 * else about it (pagination/search/sort, permission gating under
 * CONFIG_*, tombstoning on delete) still matches the other four.
 */
const router = Router();
router.use(authenticate);

router.get("/", requirePermission(PERMISSIONS.CONFIG_VIEW), categoriesController.list);
router.get("/:id", requirePermission(PERMISSIONS.CONFIG_VIEW), categoriesController.getById);
router.post("/", requirePermission(PERMISSIONS.CONFIG_CREATE), validate(createCategorySchema), categoriesController.create);
router.put("/:id", requirePermission(PERMISSIONS.CONFIG_UPDATE), validate(updateCategorySchema), categoriesController.update);
router.delete("/:id", requirePermission(PERMISSIONS.CONFIG_DELETE), categoriesController.remove);

export default router;
