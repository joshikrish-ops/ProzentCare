import { api } from "./api";
import type { ApiSuccess } from "./api";
import type { EscalationReportDto, SlaBreachReportDto, SlaComplianceReportDto, SlaReportFilter, SlaReportKey } from "../types/reportSla";

type SlaReportDtoFor<K extends SlaReportKey> = K extends "compliance-by-customer"
  ? SlaComplianceReportDto
  : K extends "compliance-by-priority"
    ? SlaComplianceReportDto
    : K extends "breach"
      ? SlaBreachReportDto
      : EscalationReportDto;

/** Reports served as a table: column titles plus rows, rendered and exported as they arrive. */
export type TableReportKey =
  | "response"
  | "resolution"
  | "compliance-by-application"
  | "compliance-by-engineer"
  | "aging"
  | "escalation-history";

export interface TableReportDto {
  columns: string[];
  rows: Array<Array<string | number>>;
}

function cleanFilter(filter: SlaReportFilter): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(filter)) {
    if (value) out[key] = value;
  }
  return out;
}

/** Sprint 27 (Reports) — the `reports/sla/*` family (backend's `reports-sla.routes.ts`), mirroring `reports.service.ts`'s own shape. */
export const reportsSlaService = {
  async get<K extends SlaReportKey>(key: K, filter: SlaReportFilter): Promise<SlaReportDtoFor<K>> {
    const res = await api.get<ApiSuccess<SlaReportDtoFor<K>>>(`/reports/sla/${key}`, { params: cleanFilter(filter) });
    return res.data.data;
  },

  async getTable(key: TableReportKey, filter: SlaReportFilter): Promise<TableReportDto> {
    const res = await api.get<ApiSuccess<TableReportDto>>(`/reports/sla/table/${key}`, { params: cleanFilter(filter) });
    return res.data.data;
  },

  async exportCsv(key: SlaReportKey | TableReportKey, filter: SlaReportFilter, table = false): Promise<void> {
    const res = await api.get<Blob>(`/reports/sla/${table ? "table/" : ""}${key}/export`, { params: cleanFilter(filter), responseType: "blob" });
    const url = URL.createObjectURL(res.data);
    const link = document.createElement("a");
    link.href = url;
    link.download = `sla-${key}-report.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};
