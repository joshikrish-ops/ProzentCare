import { Request, Response, Router } from "express";
import { z } from "zod";
import { PERMISSIONS } from "../../constants/permissions";
import { requirePermission } from "../../middleware/permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import { AppError } from "../../utils/AppError";
import { sendSuccess } from "../../utils/apiResponse";
import { asyncHandler } from "../../utils/asyncHandler";
import { ticketLinksService } from "./ticketLinks.service";

const addSchema = z.object({ body: z.object({ ticketNumber: z.string().min(1).max(50), relation: z.enum(["parent", "child", "related"]) }) });

/** Mounted under `/support/tickets/:customerId/:ticketId/links`. */
const router = Router({ mergeParams: true });

function context(req: Request) {
  if (!req.tenantDataSource || !req.user) throw AppError.unauthorized();
  return { ds: req.tenantDataSource, actor: { id: req.user.id, name: `${req.user.firstName} ${req.user.lastName}`, type: "vendor_user" as const } };
}
const handle = (fn: (req: Request) => Promise<unknown>) => asyncHandler(async (req: Request, res: Response) => sendSuccess(res, await fn(req)));

router.get("/", requirePermission(PERMISSIONS.TICKET_VIEW), handle((req) => ticketLinksService.list(context(req).ds, req.params.ticketId)));
router.post(
  "/",
  requirePermission(PERMISSIONS.TICKET_LINK_MANAGE),
  validate(addSchema),
  handle((req) => ticketLinksService.add(context(req).ds, req.params.ticketId, req.body.ticketNumber, req.body.relation, context(req).actor)),
);
router.delete("/:linkId", requirePermission(PERMISSIONS.TICKET_LINK_MANAGE), handle((req) => ticketLinksService.remove(context(req).ds, req.params.ticketId, req.params.linkId, context(req).actor)));

export default router;
