import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { paginationQuerySchema } from "../../utils/pagination";
import { auditLogService } from "./auditLog.service";
import { auditLogFilterSchema } from "./auditLog.validation";

export const auditLogController = {
  /** PRD §33's "Audit Viewer" — vendor-side, `AUDIT_VIEW`-gated (see `auditLog.routes.ts`). */
  list: asyncHandler(async (req: Request, res: Response) => {
    const query = paginationQuerySchema.parse(req.query);
    const filter = auditLogFilterSchema.parse(req.query);
    sendSuccess(res, await auditLogService.list(query, filter));
  }),

  /** PRD §31's CSV export requirement, applied to the audit log — gated separately by `REPORT_EXPORT` (see routes). */
  export: asyncHandler(async (req: Request, res: Response) => {
    const filter = auditLogFilterSchema.parse(req.query);
    const csv = await auditLogService.exportCsv(filter);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="audit-log.csv"');
    res.send(csv);
  }),
};
