import { useEffect, useState } from "react";
import clsx from "clsx";
import { Download } from "lucide-react";
import { AppLayout } from "../../layouts/AppLayout";
import { Button } from "../../components/ui/Button";
import { DateRangeFilter } from "../../components/ui/DateRangeFilter";
import { SkeletonTableRows } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { usePermission } from "../../store/auth.store";
import { reportsService } from "../../services/reports.service";
import { reportsSlaService, type TableReportKey } from "../../services/reportsSla.service";
import { customersService } from "../../services/customers.service";
import { applicationsService } from "../../services/applications.service";
import { supportTicketsService } from "../../services/supportTickets.service";
import { getApiErrorMessage } from "../../services/api";
import type { CustomerDto } from "../../types/customer";
import type { ApplicationDto } from "../../types/application";
import type { ReportFilter, ReportKey } from "../../types/report";
import type { SlaReportFilter, SlaReportKey } from "../../types/reportSla";
import type { SupportTicketFormOptionsDto } from "../../types/supportTicket";

/** A tab is either one of PRD §31's Phase 1 reports or one of Sprint 27's SLA reports — the two key spaces are disjoint strings, so a plain union works as the page's own tab-state type. */
type AnyReportKey = ReportKey | SlaReportKey | TableReportKey;

const REPORT_TABS: { key: ReportKey; label: string }[] = [
  { key: "ticket-summary", label: "Ticket Summary" },
  { key: "customer", label: "Customer" },
  { key: "application", label: "Application" },
  { key: "priority", label: "Priority" },
  { key: "severity", label: "Severity" },
  { key: "engineer", label: "Engineer" },
  { key: "aging", label: "Aging" },
];

/**
 * Sprint 27 — a second tab group, shown only to `SLA_REPORT_VIEW` holders
 * (see backend's `reports-sla.routes.ts` doc comment for why this is a
 * separate permission from the Phase 1 tabs' `REPORT_VIEW`: every role that
 * has SLA_REPORT_VIEW also has REPORT_VIEW, but not the reverse — Support
 * Engineer is the deliberate example). Kept on this same page rather than a
 * dedicated screen, consistent with this page's own header comment: a
 * report differs from a dashboard chart in shape, and these four differ from
 * the other seven only in shape and source table, not in how they're browsed.
 */
const SLA_REPORT_TABS: { key: SlaReportKey; label: string }[] = [
  { key: "compliance-by-customer", label: "SLA Compliance (Customer)" },
  { key: "compliance-by-priority", label: "SLA Compliance (Priority)" },
  { key: "breach", label: "SLA Breaches" },
  { key: "escalation", label: "Escalations" },
];
const SLA_REPORT_KEYS: SlaReportKey[] = SLA_REPORT_TABS.map((t) => t.key);
function isSlaReportKey(key: AnyReportKey): key is SlaReportKey {
  return (SLA_REPORT_KEYS as string[]).includes(key);
}

const TABLE_REPORT_TABS: { key: TableReportKey; label: string }[] = [
  { key: "response", label: "SLA Response" },
  { key: "resolution", label: "SLA Resolution" },
  { key: "compliance-by-application", label: "SLA Compliance (Application)" },
  { key: "compliance-by-engineer", label: "SLA Compliance (Engineer)" },
  { key: "aging", label: "SLA Ticket Aging" },
  { key: "escalation-history", label: "Escalation History" },
];
function isTableReportKey(key: AnyReportKey): key is TableReportKey {
  return TABLE_REPORT_TABS.some((t) => t.key === key);
}

const selectClass =
  "rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50";

interface Column {
  key: string;
  label: string;
  align?: "left" | "right";
}

/** Column defs per report — everything reads from the same generic `<table>` body below, keyed by these `key`s against each row object PRD §31's seven reports return. */
const COLUMNS: Record<ReportKey, Column[]> = {
  "ticket-summary": [
    { key: "statusName", label: "Status" },
    { key: "count", label: "Count", align: "right" },
  ],
  customer: [
    { key: "customerName", label: "Customer" },
    { key: "total", label: "Total", align: "right" },
    { key: "open", label: "Open", align: "right" },
    { key: "inProgress", label: "In Progress", align: "right" },
    { key: "resolved", label: "Resolved", align: "right" },
    { key: "closed", label: "Closed", align: "right" },
    { key: "reopened", label: "Reopened", align: "right" },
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
  engineer: [
    { key: "assigneeName", label: "Engineer" },
    { key: "total", label: "Total", align: "right" },
    { key: "open", label: "Open", align: "right" },
    { key: "inProgress", label: "In Progress", align: "right" },
    { key: "resolved", label: "Resolved", align: "right" },
    { key: "closed", label: "Closed", align: "right" },
    { key: "reopened", label: "Reopened", align: "right" },
  ],
  aging: [
    { key: "ticketNumber", label: "Ticket #" },
    { key: "customerName", label: "Customer" },
    { key: "applicationName", label: "Application" },
    { key: "priorityCode", label: "Priority" },
    { key: "severityCode", label: "Severity" },
    { key: "statusCode", label: "Status" },
    { key: "assigneeName", label: "Assignee" },
    { key: "ageDays", label: "Age (days)", align: "right" },
  ],
};

/** Sprint 27 — the SLA reports' own column defs, same generic `<table>` body, keyed by `SlaReportKey` instead of `ReportKey`. */
const SLA_COLUMNS: Record<SlaReportKey, Column[]> = {
  "compliance-by-customer": [
    { key: "label", label: "Customer" },
    { key: "totalInstances", label: "Total Instances", align: "right" },
    { key: "responseCompliancePercent", label: "Response Compliance %", align: "right" },
    { key: "resolutionCompliancePercent", label: "Resolution Compliance %", align: "right" },
    { key: "breached", label: "Breached", align: "right" },
    { key: "atRisk", label: "At Risk", align: "right" },
  ],
  "compliance-by-priority": [
    { key: "label", label: "Priority" },
    { key: "totalInstances", label: "Total Instances", align: "right" },
    { key: "responseCompliancePercent", label: "Response Compliance %", align: "right" },
    { key: "resolutionCompliancePercent", label: "Resolution Compliance %", align: "right" },
    { key: "breached", label: "Breached", align: "right" },
    { key: "atRisk", label: "At Risk", align: "right" },
  ],
  breach: [
    { key: "ticketNumber", label: "Ticket #" },
    { key: "customerName", label: "Customer" },
    { key: "priorityCode", label: "Priority" },
    { key: "responseState", label: "Response State" },
    { key: "resolutionState", label: "Resolution State" },
    { key: "responseDueAt", label: "Response Due" },
    { key: "resolutionDueAt", label: "Resolution Due" },
    { key: "breachedAt", label: "Breached At" },
  ],
  escalation: [
    { key: "ticketNumber", label: "Ticket #" },
    { key: "customerName", label: "Customer" },
    { key: "applicationName", label: "Application" },
    { key: "priorityCode", label: "Priority" },
    { key: "escalationLevel", label: "Escalation Level", align: "right" },
    { key: "lastEscalatedAt", label: "Last Escalated At" },
  ],
};

type ReportRow = Record<string, string | number | null>;

/**
 * PRD §31's seven Phase 1 reports — one screen, seven tabs (same recipe as
 * `ConfigurationPage.tsx`'s five-tab layout), sharing one filter bar (PRD
 * §32's Advanced Search field set, identical to the Ticket Queue's own
 * filters) and one generic table body driven by `COLUMNS`. Each report
 * reads the same master-store cross-customer index the Ticket Queue and
 * Sprint 7 dashboards already read — this screen differs from a dashboard
 * chart in shape (a scannable/exportable table), not in what it queries.
 */
export function ReportsPage() {
  const toast = useToast();
  const canExport = usePermission("REPORT_EXPORT");
  const canViewSlaReports = usePermission("SLA_REPORT_VIEW");

  const [tab, setTab] = useState<AnyReportKey>("ticket-summary");

  const [customerId, setCustomerId] = useState("");
  const [applicationId, setApplicationId] = useState("");
  const [ticketTypeId, setTicketTypeId] = useState("");
  const [statusId, setStatusId] = useState("");
  const [priorityId, setPriorityId] = useState("");
  const [severityId, setSeverityId] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");

  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [applications, setApplications] = useState<ApplicationDto[]>([]);
  const [options, setOptions] = useState<SupportTicketFormOptionsDto | null>(null);

  const [rows, setRows] = useState<ReportRow[]>([]);
  const [tableColumns, setTableColumns] = useState<Column[]>([]);
  const [totals, setTotals] = useState<Record<string, number> | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    customersService
      .list({ page: 1, pageSize: 100, sortBy: "name", sortDir: "ASC" })
      .then((res) => setCustomers(res.items))
      .catch(() => setCustomers([]));
    applicationsService
      .list({ page: 1, pageSize: 100, sortBy: "name", sortDir: "ASC" })
      .then((res) => setApplications(res.items))
      .catch(() => setApplications([]));
    supportTicketsService
      .getFormOptions()
      .then(setOptions)
      .catch(() => setOptions(null));
  }, []);

  const filter: ReportFilter = {
    customerId: customerId || undefined,
    applicationId: applicationId || undefined,
    ticketTypeId: ticketTypeId || undefined,
    statusId: statusId || undefined,
    priorityId: priorityId || undefined,
    severityId: severityId || undefined,
    assigneeId: assigneeId || undefined,
    createdFrom: createdFrom || undefined,
    createdTo: createdTo || undefined,
  };
  // Sprint 27 — the SLA reports' own narrower filter shape (customer +
  // priority + date range only), built from the same shared state as the
  // Phase 1 filter bar above rather than duplicating separate inputs.
  const slaFilter: SlaReportFilter = {
    customerId: customerId || undefined,
    priorityId: priorityId || undefined,
    createdFrom: createdFrom || undefined,
    createdTo: createdTo || undefined,
  };
  const usesSlaFilter = isSlaReportKey(tab) || isTableReportKey(tab);
  const filterKey = JSON.stringify(usesSlaFilter ? slaFilter : filter);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    if (isTableReportKey(tab)) {
      reportsSlaService
        .getTable(tab, slaFilter)
        .then((dto) => {
          if (cancelled) return;
          setTotals(null);
          setTableColumns(dto.columns.map((label, i) => ({ key: String(i), label })));
          setRows(dto.rows.map((cells) => Object.fromEntries(cells.map((v, i) => [String(i), v === "" ? null : v]))));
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
    }
    const request = isSlaReportKey(tab) ? reportsSlaService.get(tab, slaFilter) : reportsService.get(tab, filter);
    request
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

  const handleExport = async () => {
    setExporting(true);
    try {
      if (isTableReportKey(tab)) {
        await reportsSlaService.exportCsv(tab, slaFilter, true);
      } else if (isSlaReportKey(tab)) {
        await reportsSlaService.exportCsv(tab, slaFilter);
      } else {
        await reportsService.exportCsv(tab, filter);
      }
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to export this report"));
    } finally {
      setExporting(false);
    }
  };

  const columns = isTableReportKey(tab) ? tableColumns : isSlaReportKey(tab) ? SLA_COLUMNS[tab] : COLUMNS[tab];

  return (
    <AppLayout title="Reports" subtitle="Ticket summary, customer, application, priority, severity, engineer and aging reports">
      <div className="mb-4 flex flex-wrap gap-1 border-b border-dark-200 dark:border-dark-700">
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
        {/* Sprint 27 — a separate tab group, hidden entirely for a REPORT_VIEW-only role like Support Engineer that lacks SLA_REPORT_VIEW. */}
        {canViewSlaReports &&
          [...SLA_REPORT_TABS, ...TABLE_REPORT_TABS].map((t) => (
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
        <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className={selectClass}>
          <option value="">All customers</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {/* SlaInstanceIndex has no applicationId/ticketType/status/severity/assignee column (reports-sla.types.ts's own doc comment), so the SLA tabs only ever filter by customer, priority and date range. */}
        {!usesSlaFilter && (
          <>
            <select value={applicationId} onChange={(e) => setApplicationId(e.target.value)} className={selectClass}>
              <option value="">All applications</option>
              {applications.map((a) => (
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
          </>
        )}
        <select value={priorityId} onChange={(e) => setPriorityId(e.target.value)} className={selectClass}>
          <option value="">All priorities</option>
          {options?.priorities.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        {!usesSlaFilter && (
          <>
            <select value={severityId} onChange={(e) => setSeverityId(e.target.value)} className={selectClass}>
              <option value="">All severities</option>
              {options?.severities.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} className={selectClass}>
              <option value="">All assignees</option>
              {options?.assignableUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </>
        )}
        <DateRangeFilter from={createdFrom} to={createdTo} onFromChange={setCreatedFrom} onToChange={setCreatedTo} className={selectClass} />

        <div className="ml-auto">
          <Button
            variant="secondary"
            size="md"
            onClick={handleExport}
            loading={exporting}
            disabledReason={canExport ? undefined : "You do not have permission to export reports"}
          >
            <Download className="size-4" /> Export CSV
          </Button>
        </div>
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
    </AppLayout>
  );
}
