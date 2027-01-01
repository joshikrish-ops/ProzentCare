import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { AppError } from "../../utils/AppError";
import { paginationQuerySchema } from "../../utils/pagination";
import { supportTicketsService } from "./support-tickets.service";
import { supportQueueFilterSchema } from "./support-tickets.validation";
import { ticketsService, TicketActor, RequestMeta } from "../tickets/tickets.service";

/** Every nested `/support/tickets/:customerId/:ticketId` route needs the same three things — see routes.ts's `resolveTenant` mount. */
function requireSupportTenantContext(req: Request) {
  if (!req.customer || !req.tenantDataSource) throw AppError.unauthorized();
  return { ds: req.tenantDataSource, customer: req.customer };
}

/** The vendor-side counterpart to tickets.controller.ts's `requireTenantContext` actor shape — every Sprint 6 support action is performed by the authenticated vendor `User` (`req.user`, from middleware/auth.middleware.ts), never a TenantUser. */
function actorFrom(req: Request): TicketActor {
  if (!req.user) throw AppError.unauthorized();
  return { id: req.user.id, name: `${req.user.firstName} ${req.user.lastName}`, type: "vendor_user", permissions: req.user.permissions };
}

function metaFrom(req: Request): RequestMeta {
  return { ipAddress: req.ip, userAgent: req.get("user-agent") };
}

export const supportTicketsController = {
  listQueue: asyncHandler(async (req: Request, res: Response) => {
    const query = paginationQuerySchema.parse(req.query);
    const filter = supportQueueFilterSchema.parse(req.query);
    sendSuccess(res, await supportTicketsService.listQueue(query, filter));
  }),

  listAssignableUsers: asyncHandler(async (_req: Request, res: Response) => {
    sendSuccess(res, await supportTicketsService.listAssignableUsers());
  }),

  formOptions: asyncHandler(async (_req: Request, res: Response) => {
    sendSuccess(res, await supportTicketsService.getFormOptions());
  }),

  /** Round-3 gap-fix (finding #3, Sprint 18) — see routes.ts's doc comment; master-store-only, no tenant context needed. */
  modulesForApplication: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await ticketsService.getModulesForApplication(req.params.applicationId));
  }),

  /**
   * Round-3 gap-fix (finding #3, Sprint 18) — PRD §4 grants Support
   * Manager/Support Engineer ✓ for "Create Ticket," but no vendor-side route
   * ever existed. Reuses `ticketsService.create()` unchanged (see
   * routes.ts's doc comment on the `create` sub-router) — the only new code
   * here is resolving the actor as the authenticated vendor `User` instead
   * of a `TenantUser`, exactly like every other support-tickets action.
   */
  create: asyncHandler(async (req: Request, res: Response) => {
    const { ds, customer } = requireSupportTenantContext(req);
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    sendSuccess(res, await ticketsService.create(ds, customer, req.body, files, actorFrom(req), metaFrom(req)), 201);
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    const { ds } = requireSupportTenantContext(req);
    sendSuccess(res, await ticketsService.getById(ds, req.params.ticketId, { includeInternal: true }));
  }),

  sla: asyncHandler(async (req: Request, res: Response) => {
    const { ds } = requireSupportTenantContext(req);
    sendSuccess(res, await ticketsService.getSla(ds, req.params.ticketId));
  }),

  slaHistory: asyncHandler(async (req: Request, res: Response) => {
    const { ds } = requireSupportTenantContext(req);
    sendSuccess(res, await ticketsService.getSlaHistory(ds, req.params.ticketId));
  }),

  escalations: asyncHandler(async (req: Request, res: Response) => {
    const { ds } = requireSupportTenantContext(req);
    sendSuccess(res, (await ticketsService.getById(ds, req.params.ticketId)).escalations);
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    const { ds, customer } = requireSupportTenantContext(req);
    sendSuccess(res, await ticketsService.updateTicketFields(ds, customer, req.params.ticketId, req.body, actorFrom(req), metaFrom(req)));
  }),

  assign: asyncHandler(async (req: Request, res: Response) => {
    const { ds, customer } = requireSupportTenantContext(req);
    sendSuccess(
      res,
      await ticketsService.assignTicket(ds, customer, req.params.ticketId, req.body.assigneeId, actorFrom(req), req.user!.permissions, metaFrom(req)),
    );
  }),

  changeStatus: asyncHandler(async (req: Request, res: Response) => {
    const { ds, customer } = requireSupportTenantContext(req);
    sendSuccess(
      res,
      await ticketsService.changeStatus(ds, customer, req.params.ticketId, req.body.statusId, actorFrom(req), req.user!.permissions, metaFrom(req), {
        resolutionSummary: req.body.resolutionSummary,
        rootCause: req.body.rootCause,
        correctiveAction: req.body.correctiveAction,
        workaround: req.body.workaround,
        resolutionVersion: req.body.resolutionVersion,
        closureReason: req.body.closureReason,
        reopenReason: req.body.reopenReason,
        comment: req.body.comment,
      }, { expectedVersion: req.body.version }),
    );
  }),

  changePriority: asyncHandler(async (req: Request, res: Response) => {
    const { ds, customer } = requireSupportTenantContext(req);
    sendSuccess(res, await ticketsService.changePriority(ds, customer, req.params.ticketId, req.body.priorityId, actorFrom(req), metaFrom(req), req.body.reason));
  }),

  changeSeverity: asyncHandler(async (req: Request, res: Response) => {
    const { ds, customer } = requireSupportTenantContext(req);
    sendSuccess(res, await ticketsService.changeSeverity(ds, customer, req.params.ticketId, req.body.severityId, actorFrom(req), metaFrom(req)));
  }),

  /**
   * Sprint 24 (L1/L2/L3) — the manual-escalation dialog's submit action;
   * mirrors `changePriority`/`changeSeverity` exactly, gated at the route
   * level by `ESCALATION_EXECUTE`. Sprint 25 adds `customer` to the call —
   * absent in Sprint 24, needed now so `escalateTicket()` can notify the
   * target support group's members (see that method's own doc comment).
   */
  escalate: asyncHandler(async (req: Request, res: Response) => {
    const { ds, customer } = requireSupportTenantContext(req);
    sendSuccess(
      res,
      await ticketsService.escalateTicket(ds, customer, req.params.ticketId, req.body.targetSupportGroupId, req.body.notes ?? null, actorFrom(req), metaFrom(req)),
    );
  }),

  /** Sprint 25 (Automatic Escalation) — the escalation-history panel's "Acknowledge" button; no body, same shape as `deleteComment`/`deleteAttachment` below. */
  acknowledgeEscalation: asyncHandler(async (req: Request, res: Response) => {
    const { ds } = requireSupportTenantContext(req);
    sendSuccess(
      res,
      await ticketsService.acknowledgeEscalation(ds, req.params.ticketId, req.params.escalationId, actorFrom(req), metaFrom(req)),
    );
  }),

  addComment: asyncHandler(async (req: Request, res: Response) => {
    const { ds, customer } = requireSupportTenantContext(req);
    sendSuccess(
      res,
      await ticketsService.addComment(ds, customer, req.params.ticketId, { comment: req.body.comment, isInternal: false }, actorFrom(req), metaFrom(req)),
      201,
    );
  }),

  addInternalNote: asyncHandler(async (req: Request, res: Response) => {
    const { ds, customer } = requireSupportTenantContext(req);
    sendSuccess(
      res,
      await ticketsService.addComment(ds, customer, req.params.ticketId, { comment: req.body.comment, isInternal: true }, actorFrom(req), metaFrom(req)),
      201,
    );
  }),

  /** Round-2 gap-fix (Tier 1 #2) — a support user may edit only a comment/internal note they themselves wrote; see tickets.service.ts's `updateComment`. */
  updateComment: asyncHandler(async (req: Request, res: Response) => {
    const { ds } = requireSupportTenantContext(req);
    const actor = actorFrom(req);
    sendSuccess(
      res,
      await ticketsService.updateComment(ds, req.params.ticketId, req.params.commentId, req.body.comment, actor, metaFrom(req), {
        restrictToAuthorId: actor.id,
      }),
    );
  }),

  /** Round-2 gap-fix (Tier 1 #2) — a support user may delete only a comment/internal note they themselves wrote; see tickets.service.ts's `deleteComment`. */
  deleteComment: asyncHandler(async (req: Request, res: Response) => {
    const { ds } = requireSupportTenantContext(req);
    const actor = actorFrom(req);
    await ticketsService.deleteComment(ds, req.params.ticketId, req.params.commentId, actor, metaFrom(req), { restrictToAuthorId: actor.id });
    sendSuccess(res, { message: "Comment deleted" });
  }),

  /**
   * New Gap 13 (Round-2 cross-check finding) — before this, only the
   * customer portal could ever add a file to a ticket; a support user had
   * no upload endpoint at all despite PRD §18 listing "Upload attachments"
   * as a support action. Reuses the exact same `ticketsService.addAttachments`
   * the customer-portal route uses (`opts.includeInternal: true` since a
   * support caller's returned ticket should include internal notes, unlike
   * the customer-portal caller's default) — a ticket's attachments have no
   * vendor/customer distinction once uploaded, same reasoning
   * `downloadAttachment` above already documents.
   */
  uploadAttachments: asyncHandler(async (req: Request, res: Response) => {
    const { ds, customer } = requireSupportTenantContext(req);
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    const commentId = typeof req.body.commentId === "string" && req.body.commentId ? req.body.commentId : undefined;
    sendSuccess(
      res,
      await ticketsService.addAttachments(ds, customer, req.params.ticketId, files, actorFrom(req), metaFrom(req), commentId, { includeInternal: true }),
      201,
    );
  }),

  /**
   * PRD gap-fix (§23/§44): the vendor-side counterpart to
   * tickets.controller.ts's customer `deleteAttachment` — a support user
   * with the `ATTACHMENT_DELETE` permission (route-gated, see
   * support-tickets.routes.ts) may delete any attachment on the ticket,
   * not only ones they uploaded themselves, so `opts.restrictToUploaderId`
   * is deliberately omitted here.
   */
  deleteAttachment: asyncHandler(async (req: Request, res: Response) => {
    const { ds } = requireSupportTenantContext(req);
    await ticketsService.deleteAttachment(ds, req.params.ticketId, req.params.attachmentId, actorFrom(req), metaFrom(req));
    sendSuccess(res, { message: "Attachment deleted" });
  }),

  /**
   * Incidental gap found alongside #2 (not one of the 7 tracked in the gap
   * analysis, but discovered while fixing it): the support side had a
   * `deleteAttachment` permission wired up but no way to even list or
   * download the attachments it would delete — `TicketDto.attachments`
   * rides inside `getById` already (tickets.service.ts's `composeFullDto`),
   * but nothing let a support user retrieve the actual file. Both reuse the
   * exact same tickets.service.ts methods the customer portal uses — a
   * ticket's attachments have no vendor/customer distinction once
   * uploaded.
   */
  downloadAttachment: asyncHandler(async (req: Request, res: Response) => {
    const { ds } = requireSupportTenantContext(req);
    const { fileName, mimeType, data } = await ticketsService.downloadAttachment(ds, req.params.ticketId, req.params.attachmentId);
    res.setHeader("Content-Type", mimeType);
    res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(fileName)}"`);
    res.send(data);
  }),
};
