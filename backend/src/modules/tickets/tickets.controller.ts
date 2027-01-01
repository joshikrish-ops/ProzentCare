import { toCustomerTicket } from "./customerView";
import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { AppError } from "../../utils/AppError";
import { paginationQuerySchema } from "../../utils/pagination";
import { ticketsService } from "./tickets.service";
import { ticketListFilterSchema } from "./tickets.validation";

function requireTenantContext(req: Request) {
  if (!req.tenantUser || !req.customer || !req.tenantDataSource) throw AppError.unauthorized();
  return { tenantUser: req.tenantUser, customer: req.customer, ds: req.tenantDataSource };
}

export const ticketsController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const { ds } = requireTenantContext(req);
    const query = paginationQuerySchema.parse(req.query);
    // Round-3 gap-fix — validated (incl. the createdFrom<=createdTo /
    // updatedFrom<=updatedTo guard) via ticketListFilterSchema, same as the
    // vendor Queue's supportQueueFilterSchema.
    const filter = ticketListFilterSchema.parse(req.query);
    sendSuccess(res, await ticketsService.list(ds, query, filter));
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    const { ds } = requireTenantContext(req);
    sendSuccess(res, toCustomerTicket(await ticketsService.getById(ds, req.params.id)));
  }),

  sla: asyncHandler(async (req: Request, res: Response) => {
    const { ds } = requireTenantContext(req);
    const sla = await ticketsService.getSla(ds, req.params.id);
    sendSuccess(res, sla ? { ...sla, events: [], pauses: [] } : null);
  }),

  slaHistory: asyncHandler(async (req: Request, res: Response) => {
    const { ds } = requireTenantContext(req);
    sendSuccess(res, await ticketsService.getSlaHistory(ds, req.params.id));
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    const { ds, customer, tenantUser } = requireTenantContext(req);
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    const actor = { id: tenantUser.id, name: `${tenantUser.firstName} ${tenantUser.lastName}`, type: "tenant_user" as const };
    const meta = { ipAddress: req.ip, userAgent: req.get("user-agent") };
    sendSuccess(res, toCustomerTicket(await ticketsService.create(ds, customer, req.body, files, actor, meta)), 201);
  }),

  listAttachments: asyncHandler(async (req: Request, res: Response) => {
    const { ds } = requireTenantContext(req);
    sendSuccess(res, await ticketsService.listAttachments(ds, req.params.id));
  }),

  uploadAttachments: asyncHandler(async (req: Request, res: Response) => {
    const { ds, customer, tenantUser } = requireTenantContext(req);
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    // Round-2 gap-fix (Tier 4 #8) — `commentId` is an optional plain
    // multipart field alongside the files themselves (see
    // upload.middleware.ts; multer still populates `req.body` for
    // non-file fields), not something `validate()` covers since this
    // whole route is multipart, not JSON.
    const commentId = typeof req.body.commentId === "string" && req.body.commentId ? req.body.commentId : undefined;
    const actor = { id: tenantUser.id, name: `${tenantUser.firstName} ${tenantUser.lastName}`, type: "tenant_user" as const };
    const meta = { ipAddress: req.ip, userAgent: req.get("user-agent") };
    sendSuccess(res, toCustomerTicket(await ticketsService.addAttachments(ds, customer, req.params.id, files, actor, meta, commentId)), 201);
  }),

  downloadAttachment: asyncHandler(async (req: Request, res: Response) => {
    const { ds } = requireTenantContext(req);
    const { fileName, mimeType, data } = await ticketsService.downloadAttachment(ds, req.params.id, req.params.attachmentId);
    res.setHeader("Content-Type", mimeType);
    res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(fileName)}"`);
    res.send(data);
  }),

  /** PRD gap-fix (§23/§44) — a customer may only delete an attachment they themselves uploaded (`restrictToUploaderId`), regardless of the ticket's status. */
  deleteAttachment: asyncHandler(async (req: Request, res: Response) => {
    const { ds, tenantUser } = requireTenantContext(req);
    const actor = { id: tenantUser.id, name: `${tenantUser.firstName} ${tenantUser.lastName}`, type: "tenant_user" as const };
    const meta = { ipAddress: req.ip, userAgent: req.get("user-agent") };
    await ticketsService.deleteAttachment(ds, req.params.id, req.params.attachmentId, actor, meta, { restrictToUploaderId: tenantUser.id });
    sendSuccess(res, { message: "Attachment deleted" });
  }),

  /** PRD gap-fix (§5/§6/US-020) — see tickets.service.ts's `reopenAsCustomer` for the eligibility rule and why it reuses `changeStatus`. */
  reopen: asyncHandler(async (req: Request, res: Response) => {
    const { ds, customer, tenantUser } = requireTenantContext(req);
    const actor = { id: tenantUser.id, name: `${tenantUser.firstName} ${tenantUser.lastName}`, type: "tenant_user" as const };
    const meta = { ipAddress: req.ip, userAgent: req.get("user-agent") };
    sendSuccess(res, toCustomerTicket(await ticketsService.reopenAsCustomer(ds, customer, req.params.id, req.body.reason, actor, meta)));
  }),

  /** Round-2 gap-fix (Tier 1 #1) — see tickets.service.ts's `confirmResolutionAsCustomer` for the eligibility rule and why it reuses `changeStatus`. */
  confirmResolution: asyncHandler(async (req: Request, res: Response) => {
    const { ds, customer, tenantUser } = requireTenantContext(req);
    const actor = { id: tenantUser.id, name: `${tenantUser.firstName} ${tenantUser.lastName}`, type: "tenant_user" as const };
    const meta = { ipAddress: req.ip, userAgent: req.get("user-agent") };
    sendSuccess(res, toCustomerTicket(await ticketsService.confirmResolutionAsCustomer(ds, customer, req.params.id, actor, meta)));
  }),

  formOptions: asyncHandler(async (req: Request, res: Response) => {
    requireTenantContext(req);
    sendSuccess(res, await ticketsService.getFormOptions());
  }),

  /**
   * PRD §20/§24.5 — a customer (Customer Administrator or Customer User)
   * adding a public comment to their own ticket. Always `isInternal: false`
   * — there is no request field for it at all, so there is no way for a
   * customer-portal request to ever create an internal note (PRD §21:
   * "Customers must never receive internal notes" — the write side of that
   * same guarantee; tickets.repository.ts's `listComments` is the read
   * side). `authorType: "tenant_user"` records which store this author's
   * own record lives in, for TicketComment.ts's cross-store display-name
   * reasoning.
   */
  addComment: asyncHandler(async (req: Request, res: Response) => {
    const { ds, customer, tenantUser } = requireTenantContext(req);
    const actor = { id: tenantUser.id, name: `${tenantUser.firstName} ${tenantUser.lastName}`, type: "tenant_user" as const };
    const meta = { ipAddress: req.ip, userAgent: req.get("user-agent") };
    sendSuccess(res, await ticketsService.addComment(ds, customer, req.params.id, { comment: req.body.comment, isInternal: false }, actor, meta), 201);
  }),

  /** Round-2 gap-fix (Tier 1 #2) — a customer may edit only their own comment; see tickets.service.ts's `updateComment`. */
  updateComment: asyncHandler(async (req: Request, res: Response) => {
    const { ds, tenantUser } = requireTenantContext(req);
    const actor = { id: tenantUser.id, name: `${tenantUser.firstName} ${tenantUser.lastName}`, type: "tenant_user" as const };
    const meta = { ipAddress: req.ip, userAgent: req.get("user-agent") };
    sendSuccess(
      res,
      await ticketsService.updateComment(ds, req.params.id, req.params.commentId, req.body.comment, actor, meta, {
        restrictToAuthorId: tenantUser.id,
      }),
    );
  }),

  /** Round-2 gap-fix (Tier 1 #2) — a customer may delete only their own comment; see tickets.service.ts's `deleteComment`. */
  deleteComment: asyncHandler(async (req: Request, res: Response) => {
    const { ds, tenantUser } = requireTenantContext(req);
    const actor = { id: tenantUser.id, name: `${tenantUser.firstName} ${tenantUser.lastName}`, type: "tenant_user" as const };
    const meta = { ipAddress: req.ip, userAgent: req.get("user-agent") };
    await ticketsService.deleteComment(ds, req.params.id, req.params.commentId, actor, meta, { restrictToAuthorId: tenantUser.id });
    sendSuccess(res, { message: "Comment deleted" });
  }),

  modulesForApplication: asyncHandler(async (req: Request, res: Response) => {
    requireTenantContext(req);
    sendSuccess(res, await ticketsService.getModulesForApplication(req.params.applicationId));
  }),
};
