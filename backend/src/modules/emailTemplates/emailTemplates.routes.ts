import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import { PERMISSIONS } from "../../constants/permissions";
import { updateEmailTemplateSchema } from "./emailTemplates.validation";
import { emailTemplatesController } from "./emailTemplates.controller";

/** PRD gap-fix (§31/§36 "Configurable templates") — see `claude/ProzentCare_PRD_Gap_Analysis.md` gap #5. */
const router = Router();

router.use(authenticate);
router.get("/", requirePermission(PERMISSIONS.EMAIL_TEMPLATE_VIEW), emailTemplatesController.list);
router.get("/:event", requirePermission(PERMISSIONS.EMAIL_TEMPLATE_VIEW), emailTemplatesController.getByEvent);
router.put("/:event", requirePermission(PERMISSIONS.EMAIL_TEMPLATE_UPDATE), validate(updateEmailTemplateSchema), emailTemplatesController.update);
router.post("/:event/reset", requirePermission(PERMISSIONS.EMAIL_TEMPLATE_UPDATE), emailTemplatesController.reset);
// VIEW-gated, not UPDATE — this never persists anything, so anyone who can see this page can
// also preview a draft (including their own unsaved edit-modal content) before deciding to save it.
router.post("/:event/preview", requirePermission(PERMISSIONS.EMAIL_TEMPLATE_VIEW), validate(updateEmailTemplateSchema), emailTemplatesController.preview);

export default router;
