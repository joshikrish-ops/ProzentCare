import { runTableReport, TABLE_REPORT_KEYS, TableReportKey } from "./reports-sla-detail";
import { toCsv } from "../../utils/csv";
import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { AppError } from "../../utils/AppError";
import { reportsSlaService } from "./reports-sla.service";
import { slaReportFilterSchema } from "./reports-sla.validation";
import { slaReportToCsv } from "./reports-sla.csv";
import { SlaReportKey } from "./reports-sla.types";

const SLA_REPORT_KEYS: SlaReportKey[] = ["compliance-by-customer", "compliance-by-priority", "breach", "escalation"];

async function runSlaReport(key: SlaReportKey, filter: ReturnType<typeof slaReportFilterSchema.parse>) {
  switch (key) {
    case "compliance-by-customer":
      return reportsSlaService.complianceByCustomer(filter);
    case "compliance-by-priority":
      return reportsSlaService.complianceByPriority(filter);
    case "breach":
      return reportsSlaService.breach(filter);
    case "escalation":
      return reportsSlaService.escalation(filter);
  }
}

async function tableFor(req: Request) {
  const key = req.params.reportKey as TableReportKey;
  if (!TABLE_REPORT_KEYS.includes(key)) throw AppError.notFound("REPORT_NOT_FOUND", `Unknown SLA report "${req.params.reportKey}"`);
  return { key, dto: await runTableReport(key, slaReportFilterSchema.parse(req.query)) };
}

export const reportsSlaController = {
  table: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, (await tableFor(req)).dto);
  }),
  tableExport: asyncHandler(async (req: Request, res: Response) => {
    const { key, dto } = await tableFor(req);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="sla-${key}-report.csv"`);
    res.send(toCsv(dto.columns, dto.rows));
  }),
  complianceByCustomer: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await reportsSlaService.complianceByCustomer(slaReportFilterSchema.parse(req.query)));
  }),
  complianceByPriority: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await reportsSlaService.complianceByPriority(slaReportFilterSchema.parse(req.query)));
  }),
  breach: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await reportsSlaService.breach(slaReportFilterSchema.parse(req.query)));
  }),
  escalation: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await reportsSlaService.escalation(slaReportFilterSchema.parse(req.query)));
  }),

  /** Mirrors `reports.controller.ts`'s own `export` action exactly — one route parameterized by report key, gated by `REPORT_EXPORT` independently of `SLA_REPORT_VIEW` (see `reports-sla.routes` mount in `reports.routes.ts`). */
  export: asyncHandler(async (req: Request, res: Response) => {
    const key = req.params.reportKey as SlaReportKey;
    if (!SLA_REPORT_KEYS.includes(key)) throw AppError.notFound("REPORT_NOT_FOUND", `Unknown SLA report "${req.params.reportKey}"`);
    const filter = slaReportFilterSchema.parse(req.query);
    const dto = await runSlaReport(key, filter);
    const csv = slaReportToCsv(key, dto);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="sla-${key}-report.csv"`);
    res.send(csv);
  }),
};
