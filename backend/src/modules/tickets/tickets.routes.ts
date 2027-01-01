import { Router } from "express";
import { addPortalPhase3Routes } from "../approvals/portalApprovals";
import { ticketsController } from "./tickets.controller";
import { authenticateTenant } from "../../middleware/tenantAuth.middleware";
import { validate } from "../../middleware/validate.middleware";
import { uploadAttachments } from "./upload.middleware";
import { createTicketSchema, addCommentSchema, updateCommentSchema, reopenTicketSchema } from "./tickets.validation";

/**
 * PRD §42's `/tickets` surface — Sprint 5 scope only (customer portal:
 * create, list-own, view, attach). Every route here is gated by
 * `authenticateTenant`, not the vendor `authenticate`/`requirePermission`
 * pair every other module uses — see that middleware's doc comment for
 * why tickets need a parallel auth chain. Support-side ticket viewing
 * (PRD §25, the vendor "Ticket Queue") is explicitly Sprint 6 scope
 * (development plan): it needs the master-store support ticket index this
 * sprint only WRITES, plus assignment/status-change endpoints that don't
 * exist yet, so it isn't wired in here.
 *
 * `/form-options*` routes are mounted before `/:id` so Express doesn't
 * try to match "form-options" as a ticket id.
 */
const router = Router();
router.use(authenticateTenant);

router.get("/form-options", ticketsController.formOptions);
router.get("/form-options/applications/:applicationId/modules", ticketsController.modulesForApplication);

addPortalPhase3Routes(router);

router.get("/", ticketsController.list);
router.post("/", uploadAttachments, validate(createTicketSchema), ticketsController.create);
router.get("/:id", ticketsController.getById);
router.get("/:id/sla", ticketsController.sla);
router.get("/:id/sla/history", ticketsController.slaHistory);

router.get("/:id/attachments", ticketsController.listAttachments);
router.post("/:id/attachments", uploadAttachments, ticketsController.uploadAttachments);
router.get("/:id/attachments/:attachmentId/download", ticketsController.downloadAttachment);
// PRD gap-fix (§23/§44): a customer may delete only an attachment they
// themselves uploaded — see tickets.controller.ts's `deleteAttachment` for
// the uploader-restriction enforcement.
router.delete("/:id/attachments/:attachmentId", ticketsController.deleteAttachment);

// Sprint 6 (PRD §20/§24.5): a customer adding a public comment to their own
// ticket. Comments themselves ride inside GET /:id's TicketDto (see
// tickets.controller.ts's getById, unchanged — composeFullDto always
// resolves this route's caller to `includeInternal: false`), so there is no
// separate GET /:id/comments here.
router.post("/:id/comments", validate(addCommentSchema), ticketsController.addComment);
// Round-2 gap-fix (Tier 1 #2): a customer editing/deleting a comment they
// themselves wrote — see tickets.controller.ts's `updateComment`/`deleteComment`.
router.patch("/:id/comments/:commentId", validate(updateCommentSchema), ticketsController.updateComment);
router.delete("/:id/comments/:commentId", ticketsController.deleteComment);

// PRD gap-fix (§5/§6/US-020): a customer reopening their own resolved/closed
// ticket — see tickets.service.ts's `reopenAsCustomer` for the eligibility
// rule.
router.post("/:id/reopen", validate(reopenTicketSchema), ticketsController.reopen);

// Round-2 gap-fix (Tier 1 #1): a customer confirming a resolved ticket and
// closing it themselves — see tickets.service.ts's `confirmResolutionAsCustomer`
// for the eligibility rule.
router.post("/:id/close", ticketsController.confirmResolution);

export default router;
