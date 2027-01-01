import "./approvals.gate";
import { Request, Response, Router } from "express";
import { PERMISSIONS } from "../../constants/permissions";
import { AppDataSource } from "../../database/data-source";
import { ApprovalDelegation } from "../../entities/master/ApprovalDelegation";
import { User } from "../../entities/master/User";
import { authenticate } from "../../middleware/auth.middleware";
import { requireAnyPermission, requirePermission } from "../../middleware/permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import { AppError } from "../../utils/AppError";
import { sendSuccess } from "../../utils/apiResponse";
import { asyncHandler } from "../../utils/asyncHandler";
import { auditActorFrom, auditContextFrom, auditLogService } from "../audit/auditLog.service";
import { AUDIT_ACTIONS } from "../audit/auditLog.types";
import { TicketActor } from "../tickets/tickets.service";
import { approvalDefinitionsService } from "./approvalDefinitions.service";
import { approvalsService } from "./approvals.service";
import { decisionSchema, definitionSchema, delegationSchema, requestSchema } from "./approvals.validation";

const P = PERMISSIONS;
const DECISIONS = { approve: "APPROVED", reject: "REJECTED", "request-changes": "CHANGES_REQUESTED" } as const;

const handle = (fn: (req: Request) => Promise<unknown>, status = 200) =>
  asyncHandler(async (req: Request, res: Response) => sendSuccess(res, (await fn(req)) ?? null, status));

function vendor(req: Request): TicketActor {
  if (!req.user) throw AppError.unauthorized();
  return { id: req.user.id, name: `${req.user.firstName} ${req.user.lastName}`, type: "vendor_user" };
}

function scope(req: Request) {
  if (!req.customer || !req.tenantDataSource) throw AppError.unauthorized();
  return { ds: req.tenantDataSource, customer: req.customer };
}

const audit = (req: Request, entityType: string, entityId: string, newValue: unknown) =>
  auditLogService.record({ actor: auditActorFrom(req)!, action: AUDIT_ACTIONS.PHASE3_CONFIG_CHANGED, entityType, entityId, newValue, context: auditContextFrom(req) });

/** `/approval-definitions` — configuration. */
export const approvalDefinitionRoutes = Router();
approvalDefinitionRoutes.use(authenticate);
approvalDefinitionRoutes.get("/", requirePermission(P.WORKFLOW_VIEW), handle(() => approvalDefinitionsService.list()));
approvalDefinitionRoutes.get("/:id", requirePermission(P.WORKFLOW_VIEW), handle((req) => approvalDefinitionsService.get(req.params.id)));
const saveDefinition = (create: boolean) =>
  handle(async (req) => {
    const saved = await approvalDefinitionsService.save(create ? null : req.params.id, req.body);
    await audit(req, "ApprovalDefinition", saved.id, req.body);
    return saved;
  }, create ? 201 : 200);
approvalDefinitionRoutes.post("/", requirePermission(P.WORKFLOW_CREATE), validate(definitionSchema), saveDefinition(true));
approvalDefinitionRoutes.put("/:id", requirePermission(P.WORKFLOW_UPDATE), validate(definitionSchema), saveDefinition(false));

/** `/approvals` — the signed-in user's queue across customers. */
export const approvalRoutes = Router();
approvalRoutes.use(authenticate);
approvalRoutes.get("/", requirePermission(P.APPROVAL_VIEW), handle((req) => approvalsService.inbox(req.user!.id)));
const get = handle(async (req) => {
  const { ds } = await approvalsService.locate(req.params.id, req.user!.id);
  return approvalsService.get(ds, req.params.id);
});
approvalRoutes.get("/:id", requirePermission(P.APPROVAL_VIEW), get);
approvalRoutes.get("/:id/history", requirePermission(P.APPROVAL_VIEW), get);
for (const [path, decision] of Object.entries(DECISIONS)) {
  approvalRoutes.post(
    `/:id/${path}`,
    requirePermission(P.APPROVAL_DECIDE),
    validate(decisionSchema),
    handle(async (req) => {
      const { ds, customer } = await approvalsService.locate(req.params.id, req.user!.id);
      return approvalsService.decide(ds, customer, req.params.id, decision, req.body.comment, vendor(req));
    }),
  );
}
approvalRoutes.post(
  "/:id/delegate",
  requirePermission(P.APPROVAL_DELEGATE),
  handle(async (req) => {
    const { ds, customer } = await approvalsService.locate(req.params.id, req.user!.id);
    return approvalsService.delegateAssignment(ds, customer, req.params.id, String(req.body.toUserId ?? ""), vendor(req));
  }),
);

/** `/approval-delegations` — standing delegation for a date range. */
export const delegationRoutes = Router();
delegationRoutes.use(authenticate);
const delegations = () => AppDataSource.getRepository(ApprovalDelegation);
const mayManageOthers = (req: Request) => req.user!.permissions.has(P.WORKFLOW_UPDATE);
delegationRoutes.get(
  "/",
  requirePermission(P.APPROVAL_DELEGATE),
  handle((req) => delegations().find({ where: mayManageOthers(req) ? {} : [{ fromUserId: req.user!.id }, { toUserId: req.user!.id }], order: { startsAt: "DESC" } })),
);
delegationRoutes.post(
  "/",
  requirePermission(P.APPROVAL_DELEGATE),
  validate(delegationSchema),
  handle(async (req) => {
    const fromUserId: string = req.body.fromUserId ?? req.user!.id;
    const { toUserId, startsAt, endsAt, reason } = req.body;
    if (fromUserId !== req.user!.id && !mayManageOthers(req)) throw AppError.forbidden("FORBIDDEN", "You can only delegate your own approvals");
    if (toUserId === fromUserId) throw AppError.badRequest("INVALID_DELEGATE", "Choose someone else");
    if (endsAt <= startsAt) throw AppError.badRequest("INVALID_DATES", "The end must be after the start");
    if (!(await AppDataSource.getRepository(User).findOneBy({ id: toUserId, status: "active" }))) throw AppError.badRequest("INVALID_DELEGATE", "Choose an active user");
    const saved = await delegations().save(delegations().create({ fromUserId, toUserId, startsAt, endsAt, reason, createdBy: req.user!.id }));
    await audit(req, "ApprovalDelegation", saved.id, req.body);
    return saved;
  }, 201),
);
delegationRoutes.delete(
  "/:id",
  requirePermission(P.APPROVAL_DELEGATE),
  handle(async (req) => {
    const row = await delegations().findOneBy({ id: req.params.id });
    if (!row) throw AppError.notFound("DELEGATION_NOT_FOUND", "Delegation not found");
    if (row.fromUserId !== req.user!.id && !mayManageOthers(req)) throw AppError.forbidden("FORBIDDEN", "You can only remove your own delegation");
    await delegations().delete({ id: row.id });
    await audit(req, "ApprovalDelegation", row.id, { removed: true });
  }),
);

/** Mounted under `/support/tickets/:customerId/:ticketId/approvals`. */
export const ticketApprovalRoutes = Router({ mergeParams: true });
ticketApprovalRoutes.get("/", requirePermission(P.TICKET_VIEW), handle((req) => approvalsService.listForTicket(scope(req).ds, req.params.ticketId)));
ticketApprovalRoutes.post(
  "/",
  requireAnyPermission(P.TICKET_UPDATE, P.TICKET_RESOLVE, P.TICKET_CLOSE, P.TICKET_REOPEN),
  validate(requestSchema),
  handle((req) => approvalsService.request(scope(req).ds, scope(req).customer, req.params.ticketId, req.body.transitionId, vendor(req)), 201),
);
ticketApprovalRoutes.post(
  "/:approvalId/cancel",
  requirePermission(P.TICKET_UPDATE),
  handle(async (req) => {
    const { ds, customer } = scope(req);
    const approval = await approvalsService.get(ds, req.params.approvalId);
    if (approval.subjectId !== req.params.ticketId) throw AppError.notFound("APPROVAL_NOT_FOUND", "Approval not found");
    if (approval.requestedBy !== req.user!.id && !req.user!.permissions.has(P.WORKFLOW_UPDATE)) throw AppError.forbidden("FORBIDDEN", "Only the requester or a workflow manager can cancel this");
    return approvalsService.cancel(ds, customer, req.params.approvalId);
  }),
);
