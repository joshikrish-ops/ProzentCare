import { useEffect, useState } from "react";
import { Download, Eye } from "lucide-react";
import { AppLayout } from "../../layouts/AppLayout";
import { Button } from "../../components/ui/Button";
import { Pagination } from "../../components/ui/Pagination";
import { DateRangeFilter } from "../../components/ui/DateRangeFilter";
import { ViewDetailsModal } from "../../components/ui/ViewDetailsModal";
import { SkeletonTableRows } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { usePermission } from "../../store/auth.store";
import { auditLogsService } from "../../services/auditLogs.service";
import { getApiErrorMessage } from "../../services/api";
import type { AuditLogDto, AuditLogFilter } from "../../types/auditLog";
import type { PaginatedResult } from "../../types/user";

const DEFAULT_PAGE_SIZE = 20;

const selectClass =
  "rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50";

/** Mirrors backend/src/modules/audit/auditLog.types.ts's AUDIT_ACTIONS values. */
const ACTIONS = [
  { value: "LOGIN", label: "Login" },
  { value: "LOGIN_FAILED", label: "Login failed" },
  { value: "LOGOUT", label: "Logout" },
  { value: "USER_CREATED", label: "User created" },
  { value: "USER_UPDATED", label: "User updated" },
  { value: "USER_STATUS_CHANGED", label: "User status changed" },
  { value: "USER_DELETED", label: "User deleted" },
  { value: "CONFIG_CREATED", label: "Configuration created" },
  { value: "CONFIG_UPDATED", label: "Configuration updated" },
  { value: "CONFIG_DELETED", label: "Configuration deleted" },
];

/** entityType values this sprint's audit writers actually produce — "Session" for login/logout (auth.controller.ts), "User" for user CRUD (users.controller.ts), and each reference-data module's own `label` (priorities.module.ts/statuses.module.ts/ticketTypes.module.ts/severities.module.ts) plus "Category" (categories.controller.ts, bespoke). */
const ENTITY_TYPES = ["Session", "User", "Ticket type", "Priority", "Severity", "Status", "Category"];

/**
 * PRD §33's Audit Viewer — the cross-cutting master-store audit trail
 * (Login/Logout/User changes/Configuration changes; ticket-lifecycle events
 * are already visible per-ticket via Sprint 6's tenant-scoped AuditLog and
 * are intentionally out of scope here — see AuditLog.ts's doc comment).
 * `AUDIT_VIEW`-gated at the route level; CSV export reuses the existing
 * `REPORT_EXPORT` permission rather than a separate one.
 */
export function AuditLogPage() {
  const toast = useToast();
  const canExport = usePermission("REPORT_EXPORT");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [action, setAction] = useState("");
  const [entityType, setEntityType] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");

  const [result, setResult] = useState<PaginatedResult<AuditLogDto> | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [viewing, setViewing] = useState<AuditLogDto | null>(null);

  const filter: AuditLogFilter = {
    action: action || undefined,
    entityType: entityType || undefined,
    createdFrom: createdFrom || undefined,
    createdTo: createdTo || undefined,
  };
  const filterKey = JSON.stringify(filter);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    auditLogsService
      .list({ page, pageSize, ...filter })
      .then((data) => {
        if (!cancelled) setResult(data);
      })
      .catch((err) => {
        if (!cancelled) toast.show("error", getApiErrorMessage(err, "Failed to load the audit log"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, filterKey]);

  const handlePageSizeChange = (size: number) => {
    setPage(1);
    setPageSize(size);
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await auditLogsService.exportCsv(filter);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to export the audit log"));
    } finally {
      setExporting(false);
    }
  };

  return (
    <AppLayout title="Audit Log" subtitle="Login, logout, user and configuration changes across the platform">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select
          value={action}
          onChange={(e) => {
            setPage(1);
            setAction(e.target.value);
          }}
          className={selectClass}
        >
          <option value="">All actions</option>
          {ACTIONS.map((a) => (
            <option key={a.value} value={a.value}>
              {a.label}
            </option>
          ))}
        </select>
        <select
          value={entityType}
          onChange={(e) => {
            setPage(1);
            setEntityType(e.target.value);
          }}
          className={selectClass}
        >
          <option value="">All entity types</option>
          {ENTITY_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <DateRangeFilter
          from={createdFrom}
          to={createdTo}
          onFromChange={(v) => {
            setPage(1);
            setCreatedFrom(v);
          }}
          onToChange={(v) => {
            setPage(1);
            setCreatedTo(v);
          }}
          className={selectClass}
        />

        <div className="ml-auto">
          <Button
            variant="secondary"
            size="md"
            onClick={handleExport}
            loading={exporting}
            disabledReason={canExport ? undefined : "You do not have permission to export the audit log"}
          >
            <Download className="size-4" /> Export CSV
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-dark-200 bg-white dark:border-dark-700 dark:bg-dark-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-dark-50 text-dark-500 dark:bg-dark-800 dark:text-dark-400">
              <tr>
                <th className="px-4 py-3 font-medium">Timestamp</th>
                <th className="px-4 py-3 font-medium">User</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Entity type</th>
                <th className="px-4 py-3 font-medium">Entity ID</th>
                <th className="px-4 py-3 font-medium">IP address</th>
                <th className="px-4 py-3 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-dark-100 dark:divide-dark-800">
              {loading ? (
                <SkeletonTableRows rows={5} columns={7} />
              ) : result && result.items.length > 0 ? (
                result.items.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-4 py-3 text-dark-500 dark:text-dark-400">{new Date(entry.createdAt).toLocaleString()}</td>
                    <td className="px-4 py-3 text-dark-900 dark:text-dark-50">
                      {entry.userName ?? <span className="text-dark-400 dark:text-dark-500">System / anonymous</span>}
                      {entry.userEmail && <div className="text-xs text-dark-500 dark:text-dark-400">{entry.userEmail}</div>}
                    </td>
                    <td className="px-4 py-3 text-dark-600 dark:text-dark-300">
                      {ACTIONS.find((a) => a.value === entry.action)?.label ?? entry.action}
                    </td>
                    <td className="px-4 py-3 text-dark-600 dark:text-dark-300">{entry.entityType}</td>
                    <td className="px-4 py-3 font-mono text-xs text-dark-500 dark:text-dark-400">{entry.entityId ?? "—"}</td>
                    <td className="px-4 py-3 text-dark-500 dark:text-dark-400">{entry.ipAddress ?? "—"}</td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => setViewing(entry)}
                        className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                        title="View details"
                        aria-label="View details"
                      >
                        <Eye className="size-4" />
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-dark-500 dark:text-dark-400">
                    No audit entries for this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {result && result.total > 0 && (
          <Pagination
            page={result.page}
            pageSize={result.pageSize}
            total={result.total}
            totalPages={result.totalPages}
            onPageChange={setPage}
            onPageSizeChange={handlePageSizeChange}
          />
        )}
      </div>

      <ViewDetailsModal
        open={Boolean(viewing)}
        title={viewing ? `${ACTIONS.find((a) => a.value === viewing.action)?.label ?? viewing.action} — ${viewing.entityType}` : ""}
        onClose={() => setViewing(null)}
        fields={
          viewing
            ? [
                { label: "Timestamp", value: new Date(viewing.createdAt).toLocaleString() },
                { label: "User", value: viewing.userName },
                { label: "Email", value: viewing.userEmail },
                { label: "Entity ID", value: viewing.entityId },
                { label: "IP address", value: viewing.ipAddress },
                { label: "User agent", value: viewing.userAgent },
                { label: "Old value", value: viewing.oldValue && <pre className="whitespace-pre-wrap break-all text-xs">{viewing.oldValue}</pre> },
                { label: "New value", value: viewing.newValue && <pre className="whitespace-pre-wrap break-all text-xs">{viewing.newValue}</pre> },
              ]
            : []
        }
      />
    </AppLayout>
  );
}
