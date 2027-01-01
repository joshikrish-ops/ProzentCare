import { api } from "./api";
import type { ApiSuccess } from "./api";
import type {
  AgingReportDto,
  ApplicationReportDto,
  CustomerReportDto,
  EngineerReportDto,
  PriorityReportDto,
  ReportFilter,
  ReportKey,
  SeverityReportDto,
  TicketSummaryReportDto,
} from "../types/report";

type ReportDtoFor<K extends ReportKey> = K extends "ticket-summary"
  ? TicketSummaryReportDto
  : K extends "customer"
    ? CustomerReportDto
    : K extends "application"
      ? ApplicationReportDto
      : K extends "priority"
        ? PriorityReportDto
        : K extends "severity"
          ? SeverityReportDto
          : K extends "engineer"
            ? EngineerReportDto
            : AgingReportDto;

function cleanFilter(filter: ReportFilter): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(filter)) {
    if (value) out[key] = value;
  }
  return out;
}

/** PRD §31's seven Phase 1 reports — vendor-side, one endpoint per report key plus a shared CSV export route (backend's `reports.routes.ts`). */
export const reportsService = {
  async get<K extends ReportKey>(key: K, filter: ReportFilter): Promise<ReportDtoFor<K>> {
    const res = await api.get<ApiSuccess<ReportDtoFor<K>>>(`/reports/${key}`, { params: cleanFilter(filter) });
    return res.data.data;
  },

  /** A plain `<a href>` can't carry the vendor session's Bearer token, so the CSV is fetched as a blob first — same pattern as `tickets.service.ts`'s `downloadAttachment`. */
  async exportCsv(key: ReportKey, filter: ReportFilter): Promise<void> {
    const res = await api.get<Blob>(`/reports/${key}/export`, { params: cleanFilter(filter), responseType: "blob" });
    const url = URL.createObjectURL(res.data);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${key}-report.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};
