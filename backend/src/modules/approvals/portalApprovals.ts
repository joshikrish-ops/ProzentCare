import "./approvals.gate";
import { Request, Response, Router } from "express";
import { In } from "typeorm";
import { z } from "zod";
import { ApprovalAssignment } from "../../entities/tenant/ApprovalAssignment";
import { ApprovalInstance } from "../../entities/tenant/ApprovalInstance";
import { Ticket } from "../../entities/tenant/Ticket";
import { validate } from "../../middleware/validate.middleware";
import { AppError } from "../../utils/AppError";
import { sendSuccess } from "../../utils/apiResponse";
import { asyncHandler } from "../../utils/asyncHandler";
import { formsService } from "../forms/forms.service";
import { priorityMatrixService } from "../priority-matrix/priorityMatrix.service";
import { ticketLinksService } from "../ticket-links/ticketLinks.service";
import { approvalsService } from "./approvals.service";
import { decisionSchema } from "./approvals.validation";

const DECISIONS = { approve: "APPROVED", reject: "REJECTED", "request-changes": "CHANGES_REQUESTED" } as const;

const formScope = z.object({
  context: z.enum(["CREATE", "UPDATE"]).default("CREATE"),
  applicationId: z.string().uuid(),
  ticketTypeId: z.string().uuid(),
  categoryId: z.string().uuid().optional(),
});

function context(req: Request) {
  if (!req.tenantUser || !req.customer || !req.tenantDataSource) throw AppError.unauthorized();
  const actor = { id: req.tenantUser.id, name: `${req.tenantUser.firstName} ${req.tenantUser.lastName}`, type: "tenant_user" as const };
  return { ds: req.tenantDataSource, customer: req.customer, actor };
}

/** Only approvals the customer user is named on; vendor approvers and their comments stay internal. */
async function mine(req: Request, ticketId?: string) {
  const { ds, actor } = context(req);
  const rows = await ds.getRepository(ApprovalAssignment).findBy({ approverId: actor.id, approverKind: "tenant" });
  if (!rows.length) return [];
  const approvals = await ds.getRepository(ApprovalInstance).find({
    where: { id: In(rows.map((r) => r.approvalId)), ...(ticketId ? { subjectId: ticketId } : {}) },
    order: { createdAt: "ASC" },
  });
  const tickets = await ds.getRepository(Ticket).findBy({ id: In(approvals.map((a) => a.subjectId)) });
  return approvals.map((a) => ({
    id: a.id,
    name: a.name,
    status: a.status,
    ticketId: a.subjectId,
    ticketNumber: tickets.find((t) => t.id === a.subjectId)?.ticketNumber ?? "",
    dueAt: a.dueAt ?? null,
    awaitingMe: a.status === "PENDING" && rows.some((r) => r.approvalId === a.id && r.stepOrder === a.currentStep && r.status === "PENDING"),
  }));
}

const handle = (fn: (req: Request) => Promise<unknown>) => asyncHandler(async (req: Request, res: Response) => sendSuccess(res, await fn(req)));

/** Added to the customer portal's ticket router, which has already authenticated the customer. */
export function addPortalPhase3Routes(router: Router): void {
  // What the create and view screens need: the customer's own form and whether impact/urgency decide priority.
  router.get(
    "/forms/resolve",
    handle(async (req) => {
      const { customer } = context(req);
      const parsed = formScope.safeParse(req.query);
      if (!parsed.success) throw AppError.badRequest("VALIDATION_ERROR", "Give the application and ticket type");
      const { context: formContext, ...scope } = parsed.data;
      return {
        form: await formsService.render(formContext, { ...scope, customerId: customer.id }, true),
        priorityMatrixEnabled: (await priorityMatrixService.effective(customer.id)).enabled,
      };
    }),
  );
  router.get("/approvals/pending", handle(async (req) => (await mine(req)).filter((a) => a.awaitingMe)));
  router.get("/:id/approvals", handle((req) => mine(req, req.params.id)));
  for (const [path, decision] of Object.entries(DECISIONS)) {
    router.post(
      `/:id/approvals/:approvalId/${path}`,
      validate(decisionSchema),
      handle(async (req) => {
        const { ds, customer, actor } = context(req);
        if (!(await mine(req, req.params.id)).some((a) => a.id === req.params.approvalId)) throw AppError.notFound("APPROVAL_NOT_FOUND", "Approval not found");
        await approvalsService.decide(ds, customer, req.params.approvalId, decision, req.body.comment, actor);
        return mine(req, req.params.id);
      }),
    );
  }
  router.get("/:id/links", handle((req) => ticketLinksService.list(context(req).ds, req.params.id)));
}
