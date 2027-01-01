import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ListChecks, FolderOpen, Loader2, CheckCircle2, Archive, RotateCcw, ShieldCheck, ShieldAlert, Clock, ArrowUpRight } from "lucide-react";
import { PortalLayout } from "../../layouts/PortalLayout";
import { KpiCard } from "../../components/charts/KpiCard";
import { ChartCard } from "../../components/charts/ChartCard";
import { HBarChart } from "../../components/charts/HBarChart";
import { TrendLineChart } from "../../components/charts/TrendLineChart";
import { colorForLevel, sortByRank, complianceTone } from "../../components/charts/severityColor";
import { useToast } from "../../components/ui/Toast";
import { DateRangeFilter } from "../../components/ui/DateRangeFilter";
import { customerDashboardService } from "../../services/customerDashboard.service";
import { ticketsService } from "../../services/tickets.service";
import { getApiErrorMessage } from "../../services/api";
import type { CustomerDashboardDto } from "../../types/dashboard";
import type { TicketFormOptionsDto } from "../../types/ticket";
import { OPEN_NOTIFICATIONS_EVENT } from "../../components/notifications/openNotifications";

const actionClass =
  "rounded-md border border-dark-300 bg-white px-3 py-2 text-sm font-medium text-dark-700 hover:bg-dark-50 dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50 dark:hover:bg-dark-700";

const selectClass =
  "rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50";

/** PRD §24.2/§29 — the customer portal's landing page. Filters apply uniformly to every KPI/chart below (one filtered ticket set, not a per-chart filter), same mental model as the vendor Ticket Queue's filter bar. */
export function CustomerDashboardPage() {
  const toast = useToast();

  const [applicationId, setApplicationId] = useState("");
  const [statusId, setStatusId] = useState("");
  const [priorityId, setPriorityId] = useState("");
  const [severityId, setSeverityId] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");

  const [options, setOptions] = useState<TicketFormOptionsDto | null>(null);
  // Filter dropdown values (status/priority/severity/application) come from
  // this dashboard's OWN first, unfiltered load — not a separate lookup —
  // so "Status" only ever offers statuses this tenant actually has tickets
  // in. Pinned once on mount; later filtered reloads update `data` but
  // never shrink these options out from under the person mid-filter.
  const [filterOptions, setFilterOptions] = useState<CustomerDashboardDto | null>(null);
  const [data, setData] = useState<CustomerDashboardDto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    ticketsService.getFormOptions().then(setOptions).catch(() => setOptions(null));
    customerDashboardService.get({}).then(setFilterOptions).catch(() => setFilterOptions(null));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    customerDashboardService
      .get({
        applicationId: applicationId || undefined,
        statusId: statusId || undefined,
        priorityId: priorityId || undefined,
        severityId: severityId || undefined,
        createdFrom: createdFrom || undefined,
        createdTo: createdTo || undefined,
      })
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) toast.show("error", getApiErrorMessage(err, "Failed to load your dashboard"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applicationId, statusId, priorityId, severityId, createdFrom, createdTo]);

  const priorityLevels = (options?.priorities ?? []).map((p) => p.level).sort((a, b) => a - b);
  const severityLevels = (options?.severities ?? []).map((s) => s.level).sort((a, b) => a - b);
  const priorityLevelById = new Map((options?.priorities ?? []).map((p) => [p.id, p.level]));
  const severityLevelById = new Map((options?.severities ?? []).map((s) => [s.id, s.level]));

  return (
    <PortalLayout title="Dashboard" subtitle="Your support ticket activity at a glance">
      {/* PRD §69 — customer dashboard quick actions. */}
      <nav aria-label="Quick actions" className="mb-4 flex flex-wrap gap-2">
        <Link to="/portal/tickets/new" className={actionClass}>Create Ticket</Link>
        <Link to="/portal/tickets" className={actionClass}>View My Tickets</Link>
        <Link to="/portal/tickets" state={{ focusSearch: true }} className={actionClass}>Search Ticket</Link>
        <button type="button" className={actionClass} onClick={() => window.dispatchEvent(new Event(OPEN_NOTIFICATIONS_EVENT))}>
          View Notifications
        </button>
      </nav>
      <div className="mb-4 flex flex-wrap gap-2">
        <select value={applicationId} onChange={(e) => setApplicationId(e.target.value)} className={selectClass}>
          <option value="">All Applications</option>
          {options?.applications.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <select value={statusId} onChange={(e) => setStatusId(e.target.value)} className={selectClass}>
          <option value="">All Statuses</option>
          {filterOptions?.byStatus.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
        <select value={priorityId} onChange={(e) => setPriorityId(e.target.value)} className={selectClass}>
          <option value="">All Priorities</option>
          {filterOptions?.byPriority.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
        <select value={severityId} onChange={(e) => setSeverityId(e.target.value)} className={selectClass}>
          <option value="">All Severities</option>
          {filterOptions?.bySeverity.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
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

      {loading && !data ? (
        <p className="text-sm text-dark-500 dark:text-dark-400">Loading…</p>
      ) : data ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <KpiCard label="Total Tickets" value={data.kpis.total} icon={ListChecks} />
            <KpiCard label="Open" value={data.kpis.open} icon={FolderOpen} />
            <KpiCard label="In Progress" value={data.kpis.inProgress} icon={Loader2} tone="warning" />
            <KpiCard label="Resolved" value={data.kpis.resolved} icon={CheckCircle2} tone="good" />
            <KpiCard label="Closed" value={data.kpis.closed} icon={Archive} />
            <KpiCard label="Reopened" value={data.kpis.reopened} icon={RotateCcw} tone="serious" />
          </div>

          {/* Sprint 26 (Dashboards) — this tenant's own SLA/escalation picture, read directly from its own SlaInstance/TicketEscalation rows, filtered by the same Created date range as the rest of this page (not by Application/Status/Priority/Severity — see backend dashboards.repository.ts's doc comment for why). */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <KpiCard
              label="Response SLA Compliance"
              value={data.sla.responseCompliancePercent}
              suffix="%"
              icon={ShieldCheck}
              tone={complianceTone(data.sla.responseCompliancePercent)}
            />
            <KpiCard
              label="Resolution SLA Compliance"
              value={data.sla.resolutionCompliancePercent}
              suffix="%"
              icon={ShieldCheck}
              tone={complianceTone(data.sla.resolutionCompliancePercent)}
            />
            <KpiCard label="Breached" value={data.sla.breached} icon={ShieldAlert} tone="critical" />
            <KpiCard label="At Risk" value={data.sla.atRisk} icon={Clock} tone="warning" />
            <KpiCard label="Escalated Tickets" value={data.escalatedTickets} icon={ArrowUpRight} />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChartCard title="Ticket Trend" subtitle="Tickets created per day">
              <TrendLineChart data={data.trend} />
            </ChartCard>
            <ChartCard title="SLA Breaches" subtitle="Instances breached per day (response or resolution)">
              <TrendLineChart data={data.slaBreachTrend} emptyMessage="No SLA breaches in this window." />
            </ChartCard>
            <ChartCard title="Escalations" subtitle="Escalations triggered per day">
              <TrendLineChart data={data.escalationTrend} emptyMessage="No escalations in this window." />
            </ChartCard>
            <ChartCard title="Escalations by Trigger" subtitle="Manual vs. automatic (SLA warning/breach/breach-duration)">
              <HBarChart data={data.escalationsByTriggerType} emptyMessage="No escalations in this window." />
            </ChartCard>
            <ChartCard title="Tickets by Status">
              <HBarChart data={data.byStatus} />
            </ChartCard>
            <ChartCard title="Tickets by Priority">
              <HBarChart
                data={sortByRank(data.byPriority, priorityLevelById).map((d) => ({
                  ...d,
                  color: colorForLevel(priorityLevelById.get(d.key) ?? -1, priorityLevels),
                }))}
              />
            </ChartCard>
            <ChartCard title="Tickets by Severity">
              <HBarChart
                data={sortByRank(data.bySeverity, severityLevelById).map((d) => ({
                  ...d,
                  color: colorForLevel(severityLevelById.get(d.key) ?? -1, severityLevels),
                }))}
              />
            </ChartCard>
            <ChartCard title="Tickets by Application">
              <HBarChart data={data.byApplication} />
            </ChartCard>
          </div>
        </div>
      ) : null}
    </PortalLayout>
  );
}
