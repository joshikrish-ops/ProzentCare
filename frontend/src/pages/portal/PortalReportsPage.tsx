import { useEffect, useState } from "react";
import clsx from "clsx";
import { PortalLayout } from "../../layouts/PortalLayout";
import { DateRangeFilter } from "../../components/ui/DateRangeFilter";
import { SkeletonTableRows } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { usePortalAuthStore } from "../../store/portalAuth.store";
import { portalReportsService } from "../../services/portalReports.service";
import { ticketsService } from "../../services/tickets.service";
import { getApiErrorMessage } from "../../services/api";
import type { PortalReportFilter, PortalReportKey } from "../../types/portalReport";
import type { TicketFormOptionsDto } from "../../types/ticket";

const REPORT_TABS: { key: PortalReportKey; label: string }[] = [
  { key: "ticket-summary", label: "Ticket Summary" },
  { key: "application", label: "Application" },
  { key: "priority", label: "Priority" },
  { key: "severity", label: "Severity" },
  { key: "aging", label: "Aging" },
];

const selectClass =
  "rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50";

interface Column {
  key: string;
  label: string;
  align?: "left" | "right";
}

/** Column defs per report — mirrors the vendor `ReportsPage.tsx`'s `COLUMNS` recipe, trimmed to this portal's five-report subset. */
const COLUMNS: Record<PortalReportKey, Column[]> = {
  "ticket-summary": [
    { key: "statusName", label: "Status" },
    { key: "count", label: "Count", align: "right" },
  ],
  application: [
    { key: "applicationName", label: "Application" },
    { key: "total", label: "Total", align: "right" },
    { key: "open", label: "Open", align: "right" },
    { key: "inProgress", label: "In Progress", align: "right" },
    { key: "resolved", label: "Resolved", align: "right" },
    { key: "closed", label: "Closed", align: "right" },
    { key: "reopened", label: "Reopened", align: "right" },
  ],
  priority: [
    { key: "priorityName", label: "Priority" },
    { key: "total", label: "Total", align: "right" },
    { key: "open", label: "Open", align: "right" },
    { key: "inProgress", label: "In Progress", align: "right" },
    { key: "resolved", label: "Resolved", align: "right" },
    { key: "closed", label: "Closed", align: "right" },
    { key: "reopened", label: "Reopened", align: "right" },
  ],
  severity: [
    { key: "severityName", label: "Severity" },
    { key: "total", label: "Total", align: "right" },
    { key: "open", label: "Open", align: "right" },
    { key: "inProgress", label: "In Progress", align: "right" },
    { key: "resolved", label: "Resolved", align: "right" },
    { key: "closed", label: "Closed", align: "right" },
    { key: "reopened", label: "Reopened", align: "right" },
  ],
  aging: [
    { key: "ticketNumber", label: "Ticket #" },
    { key: "applicationName", label: "Application" },
    { key: "priorityCode", label: "Priority" },
    { key: "severityCode", label: "Severity" },
    { key: "statusName", label: "Status" },
    { key: "ageDays", label: "Age (days)", align: "right" },
  ],
};

type ReportRow = Record<string, string | number | null>;

/**
 * Round-3 gap-fix (finding #2, Sprint 17) — PRD §4's Role/Permission Matrix
 * grants "View Reports" to Customer Admin (✓) and Customer User ("Limited").
 * Visible to both roles (no `RequireTenantRole` wrapper in App.tsx, unlike
 * `PortalUsersPage.tsx`); "Limited" is enforced server-side by
 * `portal-reports.controller.ts`'s `scopeFor()` — a Customer User's numbers
 * here are their own tickets only, a Customer Admin's are the whole tenant.
 * No CSV export (unlike the vendor `ReportsPage.tsx`) — out of scope for
 * this sprint's small tenant-scoped subset.
 */
export function PortalReportsPage() {
  const toast = useToast();
  const role = usePortalAuthStore((s) => s.user?.role);

  const [tab, setTab] = useState<PortalReportKey>("ticket-summary");

  const [applicationId, setApplicationId] = useState("");
  const [statusId, setStatusId] = useState("");
  const [priorityId, setPriorityId] = useState("");
  const [severityId, setSeverityId] = useState("");
  const [ticketTypeId, setTicketTypeId] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");

  const [options, setOptions] = useState<TicketFormOptionsDto | null>(null);
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [totals, setTotals] = useState<Record<string, number> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    ticketsService.getFormOptions().then(setOptions).catch(() => setOptions(null));
  }, []);

  const filter: PortalReportFilter = {
    applicationId: applicationId || undefined,
    statusId: statusId || undefined,
    priorityId: priorityId || undefined,
    severityId: severityId || undefined,
    ticketTypeId: ticketTypeId || undefined,
    createdFrom: createdFrom || undefined,
    createdTo: createdTo || undefined,
  };
  const filterKey = JSON.stringify(filter);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    portalReportsService
      .get(tab, filter)
      .then((dto) => {
        if (cancelled) return;
        if (tab === "ticket-summary" && "totals" in dto) {
          setTotals(dto.totals as unknown as Record<string, number>);
        } else {
          setTotals(null);
        }
        setRows((dto.rows as unknown as ReportRow[]) ?? []);
      })
      .catch((err) => {
        if (!cancelled) toast.show("error", getApiErrorMessage(err, "Failed to load this report"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, filterKey]);

  const columns = COLUMNS[tab];
  const subtitle =
    role === "customer_user"
      ? "Your own tickets — Customer Users see reports scoped to tickets they created"
      : "Ticket summary, application, priority, severity and aging reports for your organization";

  return (
    <PortalLayout title="Reports" subtitle={subtitle}>
      <div className="mb-4 flex gap-1 border-b border-dark-200 dark:border-dark-700">
        {REPORT_TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={clsx(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium",
              tab === t.key
                ? "border-brand-600 text-brand-700 dark:border-brand-400 dark:text-brand-300"
                : "border-transparent text-dark-500 hover:text-dark-900 dark:text-dark-400 dark:hover:text-dark-50",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select value={applicationId} onChange={(e) => setApplicationId(e.target.value)} className={selectClass}>
          <option value="">All applications</option>
          {options?.applications.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <select value={ticketTypeId} onChange={(e) => setTicketTypeId(e.target.value)} className={selectClass}>
          <option value="">All types</option>
          {options?.ticketTypes.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <select value={statusId} onChange={(e) => setStatusId(e.target.value)} className={selectClass}>
          <option value="">All statuses</option>
          {options?.statuses.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select value={priorityId} onChange={(e) => setPriorityId(e.target.value)} className={selectClass}>
          <option value="">All priorities</option>
          {options?.priorities.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select value={severityId} onChange={(e) => setSeverityId(e.target.value)} className={selectClass}>
          <option value="">All severities</option>
          {options?.severities.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <DateRangeFilter
          from={createdFrom}
          to={createdTo}
          onFromChange={setCreatedFrom}
          onToChange={setCreatedTo}
          fromLabel="Created from"
          toLabel="Created to"
          variant="compact"
          className={selectClass}
        />
      </div>

      {tab === "ticket-summary" && totals && (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {(["total", "open", "inProgress", "resolved", "closed", "reopened"] as const).map((k) => (
            <div key={k} className="rounded-lg border border-dark-200 bg-white p-3 dark:border-dark-700 dark:bg-dark-900">
              <p className="text-xs font-medium uppercase text-dark-500 dark:text-dark-400">{k}</p>
              <p className="text-xl font-semibold text-dark-900 dark:text-dark-50">{totals[k]}</p>
            </div>
          ))}
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-dark-200 bg-white dark:border-dark-700 dark:bg-dark-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-dark-50 text-dark-500 dark:bg-dark-800 dark:text-dark-400">
              <tr>
                {columns.map((c) => (
                  <th key={c.key} className={clsx("px-4 py-3 font-medium", c.align === "right" && "text-right")}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-dark-100 dark:divide-dark-800">
              {loading ? (
                <SkeletonTableRows rows={5} columns={columns.length} />
              ) : rows.length > 0 ? (
                rows.map((row, i) => (
                  <tr key={i}>
                    {columns.map((c) => (
                      <td
                        key={c.key}
                        className={clsx("px-4 py-3 text-dark-900 dark:text-dark-50", c.align === "right" && "text-right")}
                      >
                        {row[c.key] ?? "—"}
                      </td>
                    ))}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={columns.length} className="px-4 py-8 text-center text-dark-500 dark:text-dark-400">
                    No data for this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </PortalLayout>
  );
}
