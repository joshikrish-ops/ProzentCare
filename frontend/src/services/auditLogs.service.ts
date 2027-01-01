import { api } from "./api";
import type { ApiSuccess } from "./api";
import type { PaginatedResult } from "../types/user";
import type { AuditLogDto, AuditLogFilter } from "../types/auditLog";

export interface ListAuditLogsParams extends AuditLogFilter {
  page: number;
  pageSize: number;
}

function cleanParams<T extends object>(params: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") out[key] = value;
  }
  return out;
}

/** PRD §33's Audit Viewer — vendor-side, `AUDIT_VIEW`-gated. */
export const auditLogsService = {
  async list(params: ListAuditLogsParams) {
    const res = await api.get<ApiSuccess<PaginatedResult<AuditLogDto>>>("/audit-logs", { params: cleanParams(params) });
    return res.data.data;
  },

  /** Same authenticated-blob-download pattern as `reports.service.ts`'s `exportCsv`. */
  async exportCsv(filter: AuditLogFilter): Promise<void> {
    const res = await api.get<Blob>("/audit-logs/export", { params: cleanParams(filter), responseType: "blob" });
    const url = URL.createObjectURL(res.data);
    const link = document.createElement("a");
    link.href = url;
    link.download = "audit-log.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};
