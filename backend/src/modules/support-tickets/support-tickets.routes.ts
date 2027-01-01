import ticketWorkflowRoutes from "../workflow/ticketWorkflow.routes";
import { Router } from "express";
import { ticketApprovalRoutes } from "../approvals/approvals.routes";
import ticketLinkRoutes from "../ticket-links/ticketLinks.routes";
import { supportTicketsController } from "./support-tickets.controller";
import { authenticate } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { requirePermission, requireAnyPermission } from "../../middleware/permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import { uploadAttachments } from "../tickets/upload.middleware";
import { PERMISSIONS } from "../../constants/permissions";
import {
  addCommentSchema,
  assignTicketSchema,
  changePrioritySchema,
  changeSeveritySchema,
  changeStatusSchema,
  createTicketSchema,
  escalateTicketSchema,
  updateCommentSchema,
  updateTicketFieldsSchema,
} from "../tickets/tickets.validation";

/**
 * PRD §25's Support Portal ticket surface — Sprint 6 scope (development
 * plan). Every route here is gated by the vendor `authenticate` +
 * `requirePermission` chain (dev-standards), never `authenticateTenant` —
 * these are Support Manager/Support Engineer/Super Administrator actions,
 * the mirror image of modules/tickets/tickets.routes.ts's customer-portal
 * surface, both ultimately built on the same tenant-store `Ticket` and the
 * same modules/tickets/tickets.service.ts mutation methods.
 *
 * `/:customerId/:ticketId` is nested (`mergeParams`, `resolveTenant`) the
 * same way modules/customer-users's routes are nested under
 * `/customers/:customerId/users` — a single ticket only has meaning within
 * its own customer's tenant store, and the vendor caller doesn't know which
 * tenant a ticket id belongs to until it's told (the Ticket Queue row it
 * clicked already carries `customerId`, from the master-store index).
 */
const router = Router();
router.use(authenticate);

router.get("/", requirePermission(PERMISSIONS.TICKET_VIEW), supportTicketsController.listQueue);
router.get(
  "/assignable-users",
  requireAnyPermission(PERMISSIONS.TICKET_ASSIGN, PERMISSIONS.TICKET_REASSIGN),
  supportTicketsController.listAssignableUsers,
);
router.get("/form-options", requirePermission(PERMISSIONS.TICKET_VIEW), supportTicketsController.formOptions);
// Round-3 gap-fix (finding #3, Sprint 18) — the vendor-side counterpart to
// modules/tickets/tickets.routes.ts's own `/form-options/applications/:applicationId/modules`,
// for the new Create Ticket form's Application -> Module cascade. Master-store-only
// (Application Modules aren't customer-scoped), so this reuses `ticketsService.getModulesForApplication`
// unchanged, the same way `formOptions` above already reuses `ticketsService.getFormOptions`.
router.get(
  "/form-options/applications/:applicationId/modules",
  requirePermission(PERMISSIONS.TICKET_VIEW),
  supportTicketsController.modulesForApplication,
);

/**
 * Round-3 gap-fix (finding #3, Sprint 18) — PRD §4 grants Support Manager
 * and Support Engineer ✓ for "Create Ticket," but no route ever referenced
 * the already-seeded `TICKET_CREATE` permission. This is a single-segment
 * `/:customerId` mount (create has no ticket id yet, so it can't reuse the
 * `/:customerId/:ticketId` -> `detail` nesting below), reusing `resolveTenant`
 * the exact same way that nesting does, and reusing `createTicketSchema` and
 * `ticketsService.create()` from modules/tickets *unchanged* — that service
 * method already takes an actor-agnostic `TicketActor` (`type: "tenant_user"
 * | "vendor_user"`) and `resolveTicketReferences()` is pure master-store
 * lookups with no customer-portal assumption, so a vendor-side caller needed
 * zero new service logic, only a new route + controller entry point.
 */
const create = Router({ mergeParams: true });
create.post("/", requirePermission(PERMISSIONS.TICKET_CREATE), uploadAttachments, validate(createTicketSchema), supportTicketsController.create);
router.use("/:customerId", resolveTenant, create);

const detail = Router({ mergeParams: true });

detail.use("/workflow", ticketWorkflowRoutes);
detail.use("/approvals", ticketApprovalRoutes);
detail.use("/links", ticketLinkRoutes);
detail.get("/", requirePermission(PERMISSIONS.TICKET_VIEW), supportTicketsController.getById);
detail.get("/sla", requirePermission(PERMISSIONS.TICKET_VIEW), supportTicketsController.sla);
detail.get("/sla/history", requirePermission(PERMISSIONS.TICKET_VIEW), supportTicketsController.slaHistory);
detail.get("/escalations", requirePermission(PERMISSIONS.TICKET_VIEW), supportTicketsController.escalations);
detail.put("/", requirePermission(PERMISSIONS.TICKET_UPDATE), validate(updateTicketFieldsSchema), supportTicketsController.update);
detail.patch(
  "/assign",
  requireAnyPermission(PERMISSIONS.TICKET_ASSIGN, PERMISSIONS.TICKET_REASSIGN),
  validate(assignTicketSchema),
  supportTicketsController.assign,
);
detail.patch(
  "/status",
  requireAnyPermission(PERMISSIONS.TICKET_UPDATE, PERMISSIONS.TICKET_RESOLVE, PERMISSIONS.TICKET_CLOSE, PERMISSIONS.TICKET_REOPEN),
  validate(changeStatusSchema),
  supportTicketsController.changeStatus,
);
detail.patch(
  "/priority",
  requirePermission(PERMISSIONS.TICKET_UPDATE),
  validate(changePrioritySchema),
  supportTicketsController.changePriority,
);
detail.patch(
  "/severity",
  requirePermission(PERMISSIONS.TICKET_UPDATE),
  validate(changeSeveritySchema),
  supportTicketsController.changeSeverity,
);
// Sprint 24 (L1/L2/L3) — manual escalation. `ESCALATION_EXECUTE` is granted
// to Support Manager (full escalation management) and Support Engineer
// (per that permission's own seed comment) — reused here as the closest
// semantic fit since no separate "trigger" permission exists.
detail.patch(
  "/escalate",
  requirePermission(PERMISSIONS.ESCALATION_EXECUTE),
  validate(escalateTicketSchema),
  supportTicketsController.escalate,
);
// Sprint 25 (Automatic Escalation) — "acknowledging an escalation landing on
// their own ticket," the second of `ESCALATION_EXECUTE`'s two intended uses
// per that permission's own Sprint 19 seed comment (the first being manual
// escalation above). No body — see tickets.service.ts's `acknowledgeEscalation`.
detail.patch(
  "/escalations/:escalationId/acknowledge",
  requirePermission(PERMISSIONS.ESCALATION_EXECUTE),
  supportTicketsController.acknowledgeEscalation,
);
detail.post("/comments", requirePermission(PERMISSIONS.COMMENT_CREATE), validate(addCommentSchema), supportTicketsController.addComment);
detail.post(
  "/internal-notes",
  requirePermission(PERMISSIONS.INTERNAL_NOTE_CREATE),
  validate(addCommentSchema),
  supportTicketsController.addInternalNote,
);
// Round-2 gap-fix (Tier 1 #2): author-restricted at the service layer (see
// tickets.service.ts's `updateComment`/`deleteComment`) — these permissions
// only gate whether the route exists for this role at all.
detail.patch(
  "/comments/:commentId",
  requirePermission(PERMISSIONS.COMMENT_UPDATE),
  validate(updateCommentSchema),
  supportTicketsController.updateComment,
);
detail.delete("/comments/:commentId", requirePermission(PERMISSIONS.COMMENT_DELETE), supportTicketsController.deleteComment);
// New Gap 13 (Round-2 cross-check finding): the vendor-side counterpart to
// modules/tickets/tickets.routes.ts's customer upload route — see
// support-tickets.controller.ts's `uploadAttachments`.
detail.post("/attachments", requirePermission(PERMISSIONS.ATTACHMENT_UPLOAD), uploadAttachments, supportTicketsController.uploadAttachments);
// Incidental gap fixed alongside #2: a support user could not previously
// download a ticket's attachments at all — gated on plain TICKET_VIEW since
// every support role that can see a ticket should be able to see what was
// attached to it.
detail.get("/attachments/:attachmentId/download", requirePermission(PERMISSIONS.TICKET_VIEW), supportTicketsController.downloadAttachment);
// PRD gap-fix (§23/§24/§44): vendor-side attachment delete, gated on the
// already-seeded `ATTACHMENT_DELETE` permission (constants/permissions.ts) —
// see support-tickets.controller.ts's `deleteAttachment` for why it's not
// restricted to the uploader the way the customer-portal route is.
detail.delete("/attachments/:attachmentId", requirePermission(PERMISSIONS.ATTACHMENT_DELETE), supportTicketsController.deleteAttachment);

router.use("/:customerId/:ticketId", resolveTenant, detail);

export default router;
