import { Request, Response, Router } from "express";
import { PERMISSIONS } from "../../constants/permissions";
import { requireAnyPermission, requirePermission } from "../../middleware/permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import { AppError } from "../../utils/AppError";
import { sendSuccess } from "../../utils/apiResponse";
import { asyncHandler } from "../../utils/asyncHandler";
import { ticketsService } from "../tickets/tickets.service";
import { ticketWorkflow } from "./ticketWorkflow.service";
import { overrideSchema, transitionSchema } from "./workflow.validation";

/** Mounted under `/support/tickets/:customerId/:ticketId/workflow` (the tenant is already resolved). */
const router = Router({ mergeParams: true });

function context(req: Request) {
  if (!req.customer || !req.tenantDataSource || !req.user) throw AppError.unauthorized();
  return {
    ds: req.tenantDataSource,
    customer: req.customer,
    actor: { id: req.user.id, name: `${req.user.firstName} ${req.user.lastName}`, type: "vendor_user" as const },
    meta: { ipAddress: req.ip, userAgent: req.get("user-agent") },
  };
}

const change = (override: boolean) =>
  asyncHandler(async (req: Request, res: Response) => {
    const { ds, customer, actor, meta } = context(req);
    const { statusId, version, reason, ...details } = req.body;
    sendSuccess(
      res,
      await ticketsService.changeStatus(ds, customer, req.params.ticketId, statusId, actor, req.user!.permissions, meta, details, {
        expectedVersion: version,
        ...(override ? { override: { reason } } : {}),
      }),
    );
  });

const STATUS_PERMISSIONS = [PERMISSIONS.TICKET_UPDATE, PERMISSIONS.TICKET_RESOLVE, PERMISSIONS.TICKET_CLOSE, PERMISSIONS.TICKET_REOPEN];

router.get(
  "/",
  requirePermission(PERMISSIONS.TICKET_VIEW),
  asyncHandler(async (req: Request, res: Response) => {
    const { ds, customer } = context(req);
    sendSuccess(res, await ticketWorkflow(ds, customer, req.params.ticketId, req.user!.id));
  }),
);
router.post("/transition", requireAnyPermission(...STATUS_PERMISSIONS), validate(transitionSchema), change(false));
// An override needs its own permission and still needs the ticket permission for the change (§19).
router.post("/override", requirePermission(PERMISSIONS.WORKFLOW_OVERRIDE), validate(overrideSchema), change(true));

export default router;
