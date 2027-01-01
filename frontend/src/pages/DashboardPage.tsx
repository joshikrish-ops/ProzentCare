import { useEffect, useState } from "react";
import {
  Users2,
  Building2,
  AppWindow,
  FolderOpen,
  Archive,
  UserCheck,
  ListChecks,
  UserX,
  User,
  Flame,
  ArrowUpCircle,
  Loader2,
  CheckCircle2,
  RotateCcw,
  ShieldCheck,
  ShieldAlert,
  Clock,
  ArrowUpRight,
} from "lucide-react";
import { AppLayout } from "../layouts/AppLayout";
import { KpiCard } from "../components/charts/KpiCard";
import { ChartCard } from "../components/charts/ChartCard";
import { HBarChart } from "../components/charts/HBarChart";
import { TrendLineChart } from "../components/charts/TrendLineChart";
import { colorForLevel, sortByRank, complianceTone } from "../components/charts/severityColor";
import { useToast } from "../components/ui/Toast";
import { DateRangeFilter } from "../components/ui/DateRangeFilter";
import { useAuthStore, usePermission } from "../store/auth.store";
import { dashboardsService } from "../services/dashboards.service";
import { supportTicketsService } from "../services/supportTickets.service";
import { customersService } from "../services/customers.service";
import { applicationsService } from "../services/applications.service";
import { getApiErrorMessage } from "../services/api";
import type { AdminDashboardDto, SlaDashboardKpis, SupportDashboardDto } from "../types/dashboard";
import type { CustomerDto } from "../types/customer";
import type { ApplicationDto } from "../types/application";
import type { SupportTicketFormOptionsDto } from "../types/supportTicket";

const selectClass =
  "rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50";

/**
 * PRD §26.1 (Admin Dashboard) and §30 (Support Dashboard) share one screen
 * here rather than two — this app has one unified vendor UI (AppLayout),
 * not a separately-skinned "Support Portal" vs "Administration" section
 * the way the PRD's own screen numbering implies, so each half renders
 * only for the permission its own PRD section actually implies:
 * `ADMIN_ACCESS` (only Super Administrator has this by default, same gate
 * modules/roles/roles.routes.ts already uses) for the whole-platform Admin
 * snapshot, `TICKET_VIEW` (every seeded vendor role has this) for the
 * cross-customer Support charts. A role with neither would see an empty
 * dashboard, but every seeded Sprint 2 role has at least one.
 */
export function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const toast = useToast();
  const canSeeAdmin = usePermission("ADMIN_ACCESS");
  const canSeeSupport = usePermission("TICKET_VIEW");

  return (
    <AppLayout title="Dashboard" subtitle={`Welcome, ${user?.firstName ?? ""}`}>
      <div className="space-y-6">
        {canSeeAdmin && <AdminSection toast={toast} />}
        {canSeeSupport && <SupportSection toast={toast} />}
        {!canSeeAdmin && !canSeeSupport && (
          <p className="text-sm text-dark-500 dark:text-dark-400">No dashboard is available for your role yet.</p>
        )}
      </div>
    </AppLayout>
  );
}

/** Breach split, completions and average times: the second row of SLA figures. */
function SlaDetailCards({ sla }: { sla: SlaDashboardKpis }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      <KpiCard label="Response Breaches" value={sla.responseBreached} icon={ShieldAlert} tone="critical" />
      <KpiCard label="Resolution Breaches" value={sla.resolutionBreached} icon={ShieldAlert} tone="critical" />
      <KpiCard label="SLA Completed" value={sla.completed} icon={CheckCircle2} tone="good" />
      <KpiCard label="Avg Response (min)" value={sla.averageResponseMinutes} icon={Clock} />
      <KpiCard label="Avg Resolution (min)" value={sla.averageResolutionMinutes} icon={Clock} />
    </div>
  );
}

function AdminSection({ toast }: { toast: ReturnType<typeof useToast> }) {
  const [data, setData] = useState<AdminDashboardDto | null>(null);

  useEffect(() => {
    dashboardsService
      .getAdmin()
      .then(setData)
      .catch((err) => toast.show("error", getApiErrorMessage(err, "Failed to load the admin dashboard")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!data) return null;

  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-dark-500 dark:text-dark-400">Platform Overview</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <KpiCard label="Customers" value={data.customers} icon={Building2} />
        <KpiCard label="Users" value={data.users} icon={Users2} />
        <KpiCard label="Applications" value={data.applications} icon={AppWindow} />
        <KpiCard label="Open Tickets" value={data.openTickets} icon={FolderOpen} />
        <KpiCard label="Closed Tickets" value={data.closedTickets} icon={Archive} />
        <KpiCard label="Active Support Users" value={data.activeSupportUsers} icon={UserCheck} />
      </div>

      {/* Sprint 26 (Dashboards) — whole-platform SLA/escalation snapshot, same "no filters" convention as the rest of this section. */}
      <h2 className="mb-2 mt-4 text-sm font-semibold uppercase tracking-wide text-dark-500 dark:text-dark-400">SLA & Escalations</h2>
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
      <div className="mt-3">
        <SlaDetailCards sla={data.sla} />
      </div>
      <div className="mt-3">
        <ChartCard title="Tickets by Support Level" subtitle="Open tickets by current support level">
          <HBarChart data={data.bySupportLevel} emptyMessage="No open tickets have a support level yet." />
        </ChartCard>
      </div>
    </section>
  );
}

function SupportSection({ toast }: { toast: ReturnType<typeof useToast> }) {
  const [customerId, setCustomerId] = useState("");
  const [applicationId, setApplicationId] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");

  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [applications, setApplications] = useState<ApplicationDto[]>([]);
  const [options, setOptions] = useState<SupportTicketFormOptionsDto | null>(null);
  const [data, setData] = useState<SupportDashboardDto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    customersService
      .list({ page: 1, pageSize: 100, sortBy: "name", sortDir: "ASC" })
      .then((res) => setCustomers(res.items))
      .catch(() => setCustomers([]));
    applicationsService
      .list({ page: 1, pageSize: 100, sortBy: "name", sortDir: "ASC" })
      .then((res) => setApplications(res.items))
      .catch(() => setApplications([]));
    supportTicketsService.getFormOptions().then(setOptions).catch(() => setOptions(null));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    dashboardsService
      .getSupport({
        customerId: customerId || undefined,
        applicationId: applicationId || undefined,
        createdFrom: createdFrom || undefined,
        createdTo: createdTo || undefined,
      })
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) toast.show("error", getApiErrorMessage(err, "Failed to load the support dashboard"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId, applicationId, createdFrom, createdTo]);

  const priorityLevels = (options?.priorities ?? []).map((p) => p.level).sort((a, b) => a - b);
  const severityLevels = (options?.severities ?? []).map((s) => s.level).sort((a, b) => a - b);
  const priorityLevelByCode = new Map((options?.priorities ?? []).map((p) => [p.code, p.level]));
  const severityLevelByCode = new Map((options?.severities ?? []).map((s) => [s.code, s.level]));

  return (
    <section>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-dark-500 dark:text-dark-400">Support</h2>
        <div className="flex flex-wrap gap-2">
          <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className={selectClass}>
            <option value="">All Customers</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select value={applicationId} onChange={(e) => setApplicationId(e.target.value)} className={selectClass}>
            <option value="">All Applications</option>
            {applications.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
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
      </div>

      {loading && !data ? (
        <p className="text-sm text-dark-500 dark:text-dark-400">Loading…</p>
      ) : data ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <KpiCard label="Total Tickets" value={data.kpis.total} icon={ListChecks} />
            <KpiCard label="Unassigned" value={data.kpis.unassigned} icon={UserX} tone="warning" />
            <KpiCard label="My Tickets" value={data.kpis.myTickets} icon={User} />
            <KpiCard label="Critical" value={data.kpis.critical} icon={Flame} tone="critical" />
            <KpiCard label="High Priority" value={data.kpis.highPriority} icon={ArrowUpCircle} tone="serious" />
            <KpiCard label="Open" value={data.kpis.open} icon={FolderOpen} />
            <KpiCard label="In Progress" value={data.kpis.inProgress} icon={Loader2} tone="warning" />
            <KpiCard label="Resolved" value={data.kpis.resolved} icon={CheckCircle2} tone="good" />
            <KpiCard label="Closed" value={data.kpis.closed} icon={Archive} />
            <KpiCard label="Reopened" value={data.kpis.reopened} icon={RotateCcw} tone="serious" />
          </div>

          {/* Sprint 26 (Dashboards) — cross-customer SLA/escalation snapshot, from the master `SlaInstanceIndex`/`SupportTicketIndex` projections (no tenant fan-out). Narrowed by the same Customer/date-range filters above; `applicationId` doesn't narrow this row specifically — see backend dashboards.repository.ts's doc comment. */}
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
          <SlaDetailCards sla={data.sla} />

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChartCard title="Tickets by Support Level" subtitle="Open tickets by current support level">
              <HBarChart data={data.bySupportLevel} emptyMessage="No open tickets have a support level yet." />
            </ChartCard>
            <ChartCard title="Ticket Trend" subtitle="Tickets created per day">
              <TrendLineChart data={data.trend} />
            </ChartCard>
            <ChartCard title="SLA Breaches" subtitle="Instances breached per day (response or resolution)">
              <TrendLineChart data={data.slaBreachTrend} emptyMessage="No SLA breaches in this window." />
            </ChartCard>
            <ChartCard title="Escalations" subtitle="Tickets escalated per day (most recent escalation per ticket)">
              <TrendLineChart data={data.escalationTrend} emptyMessage="No escalations in this window." />
            </ChartCard>
            <ChartCard title="Ticket Aging" subtitle="Age of currently-open tickets">
              <HBarChart
                data={data.aging.map((b) => ({
                  key: b.key,
                  label: b.label,
                  count: b.count,
                  color:
                    b.key === "0-1"
                      ? "var(--chart-status-good)"
                      : b.key === "1-3"
                        ? "var(--chart-status-good)"
                        : b.key === "3-7"
                          ? "var(--chart-status-warning)"
                          : b.key === "7-14"
                            ? "var(--chart-status-serious)"
                            : "var(--chart-status-critical)",
                }))}
              />
            </ChartCard>
            <ChartCard title="Priority Distribution">
              <HBarChart
                data={sortByRank(data.byPriority, priorityLevelByCode).map((d) => ({
                  ...d,
                  color: colorForLevel(priorityLevelByCode.get(d.key) ?? -1, priorityLevels),
                }))}
              />
            </ChartCard>
            <ChartCard title="Severity Distribution">
              <HBarChart
                data={sortByRank(data.bySeverity, severityLevelByCode).map((d) => ({
                  ...d,
                  color: colorForLevel(severityLevelByCode.get(d.key) ?? -1, severityLevels),
                }))}
              />
            </ChartCard>
            <ChartCard title="Application Distribution">
              <HBarChart data={data.byApplication} />
            </ChartCard>
            <ChartCard title="Engineer Workload" subtitle="Open tickets per assignee">
              <HBarChart data={data.engineerWorkload} emptyMessage="No tickets are currently assigned." />
            </ChartCard>
          </div>
        </div>
      ) : null}
    </section>
  );
}
