import { portalApi } from "./portalApi";
import type { ApiSuccess } from "./api";
import type {
  AgingReportDto,
  ApplicationReportDto,
  PortalReportFilter,
  PortalReportKey,
  PriorityReportDto,
  SeverityReportDto,
  TicketSummaryReportDto,
} from "../types/portalReport";

type PortalReportDtoFor<K extends PortalReportKey> = K extends "ticket-summary"
  ? TicketSummaryReportDto
  : K extends "application"
    ? ApplicationReportDto
    : K extends "priority"
      ? PriorityReportDto
      : K extends "severity"
        ? SeverityReportDto
        : AgingReportDto;

function cleanFilter(filter: PortalReportFilter): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(filter)) {
    if (value) out[key] = value;
  }
  return out;
}

/**
 * Round-3 gap-fix (finding #2, Sprint 17) — the customer-portal counterpart
 * to `reports.service.ts`, hitting `/portal/reports/*` (resolved from the
 * tenant JWT, see backend's `portal-reports.routes.ts`) instead of the
 * vendor-run `/reports/*`. No CSV export — deliberately out of scope for
 * this "small tenant-scoped subset" (see `ProzentCare_Round3_Sprint_Plan.md`).
 */
export const portalReportsService = {
  async get<K extends PortalReportKey>(key: K, filter: PortalReportFilter): Promise<PortalReportDtoFor<K>> {
    const res = await portalApi.get<ApiSuccess<PortalReportDtoFor<K>>>(`/portal/reports/${key}`, { params: cleanFilter(filter) });
    return res.data.data;
  },
};
