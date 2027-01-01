import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { AppError } from "../../utils/AppError";
import { reportsService } from "./reports.service";
import { reportFilterSchema } from "./reports.validation";
import { reportToCsv } from "./reports.csv";
import { ReportKey } from "./reports.types";

const REPORT_KEYS: ReportKey[] = ["ticket-summary", "customer", "application", "priority", "severity", "engineer", "aging"];

async function runReport(key: ReportKey, filter: ReturnType<typeof reportFilterSchema.parse>) {
  switch (key) {
    case "ticket-summary":
      return reportsService.ticketSummary(filter);
    case "customer":
      return reportsService.customer(filter);
    case "application":
      return reportsService.application(filter);
    case "priority":
      return reportsService.priority(filter);
    case "severity":
      return reportsService.severity(filter);
    case "engineer":
      return reportsService.engineer(filter);
    case "aging":
      return reportsService.aging(filter);
  }
}

export const reportsController = {
  ticketSummary: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await reportsService.ticketSummary(reportFilterSchema.parse(req.query)));
  }),
  customer: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await reportsService.customer(reportFilterSchema.parse(req.query)));
  }),
  application: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await reportsService.application(reportFilterSchema.parse(req.query)));
  }),
  priority: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await reportsService.priority(reportFilterSchema.parse(req.query)));
  }),
  severity: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await reportsService.severity(reportFilterSchema.parse(req.query)));
  }),
  engineer: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await reportsService.engineer(reportFilterSchema.parse(req.query)));
  }),
  aging: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await reportsService.aging(reportFilterSchema.parse(req.query)));
  }),

  /** PRD §31's CSV export requirement — one route parameterized by report key, gated by `REPORT_EXPORT` independently of the view routes' `REPORT_VIEW` (see `reports.routes.ts`). */
  export: asyncHandler(async (req: Request, res: Response) => {
    const key = req.params.reportKey as ReportKey;
    if (!REPORT_KEYS.includes(key)) throw AppError.notFound("REPORT_NOT_FOUND", `Unknown report "${req.params.reportKey}"`);
    const filter = reportFilterSchema.parse(req.query);
    const dto = await runReport(key, filter);
    const csv = reportToCsv(key, dto);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${key}-report.csv"`);
    res.send(csv);
  }),
};
