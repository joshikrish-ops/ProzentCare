import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Search } from "lucide-react";
import { AppLayout } from "../../layouts/AppLayout";
import { Button } from "../../components/ui/Button";
import { Pagination } from "../../components/ui/Pagination";
import { DateRangeFilter } from "../../components/ui/DateRangeFilter";
import { SkeletonTableRows } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { slaPoliciesService } from "../../services/slaPolicies.service";
import { supportLevelsService } from "../../services/supportLevels.service";
import { supportTicketsService } from "../../services/supportTickets.service";
import { customersService } from "../../services/customers.service";
import { applicationsService } from "../../services/applications.service";
import { applicationModulesService } from "../../services/applicationModules.service";
import { getApiErrorMessage } from "../../services/api";
import { useAuthStore, usePermission } from "../../store/auth.store";
import { BulkActions } from "../../components/tickets/BulkActions";
import { SlaBadge } from "../../components/sla/SlaBadge";
import { isAtRiskDimension } from "../../components/sla/slaFormat";
import type { PaginatedResult } from "../../types/user";
import type { CustomerDto } from "../../types/customer";
import type { ApplicationDto } from "../../types/application";
import type { ApplicationModuleDto } from "../../types/applicationModule";
import type { SupportQueueItemDto, SupportTicketFormOptionsDto } from "../../types/supportTicket";

const DEFAULT_PAGE_SIZE = 10;

const COLUMNS: { label: string; sortBy?: string }[] = [
  { label: "Ticket #", sortBy: "ticketNumber" },
  { label: "Customer", sortBy: "customerName" },
  { label: "Application", sortBy: "applicationName" },
  { label: "Summary", sortBy: "summary" },
  { label: "Priority", sortBy: "priorityCode" },
  { label: "Severity", sortBy: "severityCode" },
  { label: "Status", sortBy: "statusCode" },
  { label: "SLA" },
  { label: "Assigned To", sortBy: "assigneeName" },
  { label: "Created", sortBy: "createdAt" },
  { label: "Updated", sortBy: "updatedAt" },
];

const PRIORITY_BADGE: Record<string, string> = {
  P1: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  P2: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300",
  P3: "bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-300",
  P4: "bg-dark-100 text-dark-600 dark:bg-dark-800 dark:text-dark-300",
};

const selectClass =
  "rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50";

/**
 * Sprint 23 (SLA UI) — the Queue's SLA column shows one badge per row, not
 * two, so this picks whichever of the response/resolution dimensions is
 * "worse" by a fixed precedence (a breach anywhere outranks an at-risk
 * dimension, which outranks a merely-running one, and so on). `null` means
 * neither dimension has an SLA policy attached.
 */
/** Lower = more urgent; an at-risk `RUNNING` dimension ranks just under a breach, above every other state. */
function queueSlaRank(state: string, atRisk: boolean): number {
  if (state === "BREACHED") return 0;
  if (state === "RUNNING") return atRisk ? 1 : 2;
  const REST: Record<string, number> = { PAUSED: 3, NOT_STARTED: 4, COMPLETED: 5, CANCELLED: 6, NOT_ASSIGNED: 7 };
  return REST[state] ?? 99;
}

function worseQueueSlaState(item: SupportQueueItemDto, now: Date): { state: string; atRisk: boolean } | null {
  if (!item.slaResponseState && !item.slaResolutionState) return null;
  const dims = [
    { state: item.slaResponseState, dueAt: item.slaResponseDueAt },
    { state: item.slaResolutionState, dueAt: item.slaResolutionDueAt },
  ].filter((d): d is { state: string; dueAt: string | null } => !!d.state);

  let best: { state: string; atRisk: boolean } | null = null;
  for (const d of dims) {
    const atRisk = isAtRiskDimension(d.state, d.dueAt, now);
    if (!best || queueSlaRank(d.state, atRisk) < queueSlaRank(best.state, best.atRisk)) {
      best = { state: d.state, atRisk };
    }
  }
  return best;
}

interface TicketQueuePageProps {
  /**
   * PRD gap-fix (§26 "My Tickets" screen, distinct from the Queue) — when
   * set, the queue is pinned to this vendor user's own assigned tickets and
   * the assignee filter (redundant once pinned) is hidden, rather than
   * duplicating this whole page's filter/table/pagination logic in a
   * second component. `MyTicketsPage` below is the thin wrapper that
   * supplies the current user's own id.
   */
  lockAssigneeId?: string;
  /**
   * Sprint 23 (SLA UI) — same pattern as `lockAssigneeId`: when set, the
   * queue is pinned to this SLA status and its own filter dropdown
   * (redundant once pinned) is hidden. `AtRiskQueuePage` below is the
   * "At Risk" nav entry this backs, reusing the Queue rather than a second
   * page (same reasoning as `MyTicketsPage`/`AdvancedSearchPage`).
   */
  lockSlaStatus?: "AT_RISK" | "BREACHED";
  title?: string;
  subtitle?: string;
}

/** PRD §25.2: the cross-customer Ticket Queue, backed by the master-store support ticket index — one SELECT instead of fanning out across every tenant store. */
export function TicketQueuePage({
  lockAssigneeId,
  lockSlaStatus,
  title = "Ticket Queue",
  subtitle = "Every open support ticket, across every customer",
}: TicketQueuePageProps = {}) {
  const toast = useToast();
  const navigate = useNavigate();
  // Round-3 gap-fix (finding #3, Sprint 18) — PRD §4 "Create Ticket" for
  // Support Manager/Support Engineer; shown on every variant of this shared
  // component (Queue, My Tickets, Advanced Search) since all three are
  // reachable entry points into the vendor's ticket work, gated the same way
  // CustomersPage.tsx gates its own "New customer" action.
  const canCreate = usePermission("TICKET_CREATE");
  const canAssignTickets = usePermission("TICKET_ASSIGN");
  const canReassignTickets = usePermission("TICKET_REASSIGN");
  const canUpdateTickets = usePermission("TICKET_UPDATE");
  const canAssignAny = canAssignTickets || canReassignTickets;
  const canBulk = canAssignAny || canUpdateTickets;

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [search, setSearch] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [applicationId, setApplicationId] = useState("");
  const [moduleId, setModuleId] = useState("");
  const [ticketTypeId, setTicketTypeId] = useState("");
  const [statusId, setStatusId] = useState("");
  const [priorityId, setPriorityId] = useState("");
  const [severityId, setSeverityId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [sort, setSort] = useState<{ by: string; dir: "ASC" | "DESC" }>({ by: "updatedAt", dir: "DESC" });
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [assigneeId, setAssigneeId] = useState(lockAssigneeId ?? "");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");
  const [updatedFrom, setUpdatedFrom] = useState("");
  const [updatedTo, setUpdatedTo] = useState("");
  const [slaStatus, setSlaStatus] = useState<"" | "AT_RISK" | "BREACHED" | "NOT_ASSIGNED">(lockSlaStatus ?? "");
  const [supportLevelId, setSupportLevelId] = useState("");
  const [slaPolicyId, setSlaPolicyId] = useState("");
  const [escalated, setEscalated] = useState<"" | "true" | "false">("");
  const [dueBefore, setDueBefore] = useState("");
  const [levels, setLevels] = useState<{ id: string; name: string }[]>([]);
  const [policies, setPolicies] = useState<{ id: string; name: string }[]>([]);

  const [result, setResult] = useState<PaginatedResult<SupportQueueItemDto> | null>(null);
  const [loading, setLoading] = useState(true);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [applications, setApplications] = useState<ApplicationDto[]>([]);
  const [modules, setModules] = useState<ApplicationModuleDto[]>([]);
  const [options, setOptions] = useState<SupportTicketFormOptionsDto | null>(null);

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
    // Both lists need their own view permission; without it the filter is simply not offered.
    supportLevelsService
      .list({ page: 1, pageSize: 100, sortBy: "level", sortDir: "ASC" })
      .then((res) => setLevels(res.items))
      .catch(() => setLevels([]));
    slaPoliciesService.listActive().then(setPolicies).catch(() => setPolicies([]));
  }, []);

  // Round-2 gap-fix (Tier 1 #4) — a module belongs to one application, so
  // its dropdown is populated only once one is selected (the same cascade
  // the Create Ticket form already uses); switching applications clears any
  // module filter that no longer applies rather than silently keeping a
  // stale, now-invisible one selected.
  useEffect(() => {
    if (!applicationId) {
      setModules([]);
      setModuleId("");
      return;
    }
    applicationModulesService
      .list(applicationId, { page: 1, pageSize: 500, sortBy: "name", sortDir: "ASC" })
      .then((res) => setModules(res.items.filter((m) => m.status === "active")))
      .catch(() => setModules([]));
    setModuleId("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applicationId]);

  const load = async () => {
    setLoading(true);
    try {
      const data = await supportTicketsService.listQueue({
        page,
        pageSize,
        sortBy: sort.by,
        sortDir: sort.dir,
        search: search || undefined,
        customerId: customerId || undefined,
        applicationId: applicationId || undefined,
        moduleId: moduleId || undefined,
        ticketTypeId: ticketTypeId || undefined,
        statusId: statusId || undefined,
        priorityId: priorityId || undefined,
        severityId: severityId || undefined,
        categoryId: categoryId || undefined,
        assigneeId: assigneeId || undefined,
        createdFrom: createdFrom || undefined,
        createdTo: createdTo || undefined,
        updatedFrom: updatedFrom || undefined,
        updatedTo: updatedTo || undefined,
        slaStatus: slaStatus || undefined,
        supportLevelId: supportLevelId || undefined,
        slaPolicyId: slaPolicyId || undefined,
        escalated: escalated || undefined,
        // The chosen day is included.
        dueBefore: dueBefore ? `${dueBefore}T23:59:59.999Z` : undefined,
      });
      setResult(data);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to load the ticket queue"));
    } finally {
      setLoading(false);
    }
  };

  // A selection only ever refers to rows currently on screen.
  useEffect(() => {
    setSelectedIds([]);
  }, [result?.page, result?.pageSize, search, customerId, applicationId, moduleId, ticketTypeId, statusId, priorityId, severityId, categoryId, assigneeId, createdFrom, createdTo, updatedFrom, updatedTo, slaStatus, supportLevelId, slaPolicyId, escalated, dueBefore]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    page,
    pageSize,
    search,
    customerId,
    applicationId,
    moduleId,
    ticketTypeId,
    statusId,
    priorityId,
    severityId,
    categoryId,
    sort,
    assigneeId,
    createdFrom,
    createdTo,
    updatedFrom,
    updatedTo,
    slaStatus,
    supportLevelId,
    slaPolicyId,
    escalated,
    dueBefore,
  ]);

  const handlePageSizeChange = (size: number) => {
    setPage(1);
    setPageSize(size);
  };

  const withReset = <T,>(setter: (v: T) => void) => (v: T) => {
    setPage(1);
    setter(v);
  };

  return (
    <AppLayout
      title={title}
      subtitle={subtitle}
      actions={
        canCreate && (
          <Button onClick={() => navigate("/admin/tickets/new")}>
            <Plus className="size-4" /> Create Ticket
          </Button>
        )
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-dark-400" />
          <input
            value={search}
            onChange={(e) => withReset(setSearch)(e.target.value)}
            placeholder="Search by ticket number, summary or description"
            className="w-full rounded-md border border-dark-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
          />
        </div>
        <select value={customerId} onChange={(e) => withReset(setCustomerId)(e.target.value)} className={selectClass}>
          <option value="">All customers</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select value={applicationId} onChange={(e) => withReset(setApplicationId)(e.target.value)} className={selectClass}>
          <option value="">All applications</option>
          {applications.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <select
          value={moduleId}
          onChange={(e) => withReset(setModuleId)(e.target.value)}
          disabled={!applicationId}
          title={applicationId ? undefined : "Select an application to filter by module"}
          className={selectClass}
        >
          <option value="">All modules</option>
          {modules.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <select value={ticketTypeId} onChange={(e) => withReset(setTicketTypeId)(e.target.value)} className={selectClass}>
          <option value="">All types</option>
          {options?.ticketTypes.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <select value={statusId} onChange={(e) => withReset(setStatusId)(e.target.value)} className={selectClass}>
          <option value="">All statuses</option>
          {options?.statuses.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select value={priorityId} onChange={(e) => withReset(setPriorityId)(e.target.value)} className={selectClass}>
          <option value="">All priorities</option>
          {options?.priorities.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select value={severityId} onChange={(e) => withReset(setSeverityId)(e.target.value)} className={selectClass}>
          <option value="">All severities</option>
          {options?.severities.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select aria-label="Category" value={categoryId} onChange={(e) => withReset(setCategoryId)(e.target.value)} className={selectClass}>
          <option value="">All categories</option>
          {options?.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {!lockAssigneeId && (
          <select value={assigneeId} onChange={(e) => withReset(setAssigneeId)(e.target.value)} className={selectClass}>
            <option value="">All assignees</option>
            {options?.assignableUsers.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        )}
        {!lockSlaStatus && (
          <select
            value={slaStatus}
            onChange={(e) => withReset(setSlaStatus)(e.target.value as "" | "AT_RISK" | "BREACHED" | "NOT_ASSIGNED")}
            className={selectClass}
          >
            <option value="">All SLA statuses</option>
            <option value="AT_RISK">At risk</option>
            <option value="BREACHED">Breached</option>
            <option value="NOT_ASSIGNED">No SLA assigned</option>
          </select>
        )}
        {levels.length > 0 && (
          <select aria-label="Support level" value={supportLevelId} onChange={(e) => withReset(setSupportLevelId)(e.target.value)} className={selectClass}>
            <option value="">All support levels</option>
            {levels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        )}
        {policies.length > 0 && (
          <select aria-label="SLA policy" value={slaPolicyId} onChange={(e) => withReset(setSlaPolicyId)(e.target.value)} className={selectClass}>
            <option value="">All SLA policies</option>
            {policies.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
        <select
          aria-label="Escalated"
          value={escalated}
          onChange={(e) => withReset(setEscalated)(e.target.value as "" | "true" | "false")}
          className={selectClass}
        >
          <option value="">Escalated or not</option>
          <option value="true">Escalated</option>
          <option value="false">Not escalated</option>
        </select>
        <label className="flex items-center gap-1 text-sm text-dark-500 dark:text-dark-400">
          Resolution due by:
          <input type="date" value={dueBefore} onChange={(e) => withReset(setDueBefore)(e.target.value)} className={selectClass} />
        </label>
        <span className="text-sm text-dark-500 dark:text-dark-400">Created:</span>
        <DateRangeFilter
          from={createdFrom}
          to={createdTo}
          onFromChange={withReset(setCreatedFrom)}
          onToChange={withReset(setCreatedTo)}
          className={selectClass}
        />
        {/* Round-2 gap-fix (Tier 1 #4) — PRD §32's Updated-Date range, alongside the existing Created-Date one above. */}
        <span className="text-sm text-dark-500 dark:text-dark-400">Updated:</span>
        <DateRangeFilter
          from={updatedFrom}
          to={updatedTo}
          onFromChange={withReset(setUpdatedFrom)}
          onToChange={withReset(setUpdatedTo)}
          className={selectClass}
        />
      </div>

      {canBulk && options && (
        <BulkActions
          selected={result?.items.filter((t) => selectedIds.includes(t.ticketId)) ?? []}
          options={options}
          canAssign={canAssignAny}
          canUpdate={canUpdateTickets}
          onDone={() => {
            setSelectedIds([]);
            void load();
          }}
        />
      )}

      <div className="overflow-hidden rounded-lg border border-dark-200 bg-white dark:border-dark-700 dark:bg-dark-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-dark-50 text-dark-500 dark:bg-dark-800 dark:text-dark-400">
              <tr>
                {canBulk && (
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all tickets on this page"
                      checked={Boolean(result?.items.length) && selectedIds.length === result?.items.length}
                      onChange={(e) => setSelectedIds(e.target.checked ? (result?.items.map((t) => t.ticketId) ?? []) : [])}
                    />
                  </th>
                )}
                {COLUMNS.map((c) => (
                  <th key={c.label} className="px-4 py-3 font-medium" aria-sort={c.sortBy === sort.by ? (sort.dir === "ASC" ? "ascending" : "descending") : undefined}>
                    {c.sortBy ? (
                      <button
                        type="button"
                        className="font-medium hover:underline"
                        onClick={() => {
                          setPage(1);
                          setSort((prev) => ({ by: c.sortBy!, dir: prev.by === c.sortBy && prev.dir === "ASC" ? "DESC" : "ASC" }));
                        }}
                      >
                        {c.label}
                        {sort.by === c.sortBy ? (sort.dir === "ASC" ? " ▲" : " ▼") : ""}
                      </button>
                    ) : (
                      c.label
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-dark-100 dark:divide-dark-800">
              {loading ? (
                <SkeletonTableRows rows={5} columns={canBulk ? 12 : 11} />
              ) : result && result.items.length > 0 ? (
                result.items.map((t) => (
                  <tr
                    key={t.ticketId}
                    className="cursor-pointer hover:bg-dark-50 dark:hover:bg-dark-800"
                    onClick={() => navigate(`/admin/tickets/${t.customerId}/${t.ticketId}`)}
                  >
                    {canBulk && (
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label={`Select ${t.ticketNumber}`}
                          checked={selectedIds.includes(t.ticketId)}
                          onChange={(e) => setSelectedIds((prev) => (e.target.checked ? [...prev, t.ticketId] : prev.filter((id) => id !== t.ticketId)))}
                        />
                      </td>
                    )}
                    <td className="px-4 py-3 font-mono text-xs font-medium text-brand-600 dark:text-brand-400">{t.ticketNumber}</td>
                    <td className="px-4 py-3 text-dark-900 dark:text-dark-50">{t.customerName}</td>
                    <td className="px-4 py-3 text-dark-600 dark:text-dark-300">
                      {t.applicationName}
                      {t.moduleName ? ` / ${t.moduleName}` : ""}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-dark-900 dark:text-dark-50">{t.summary}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${PRIORITY_BADGE[t.priorityCode] ?? "bg-dark-100 text-dark-600"}`}>
                        {t.priorityCode}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-dark-600 dark:text-dark-300">{t.severityCode}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-950 dark:text-brand-300">
                        {t.statusCode}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {(() => {
                        const sla = worseQueueSlaState(t, new Date());
                        if (!sla) return <span className="text-xs text-dark-400 dark:text-dark-500">No SLA</span>;
                        return (
                          <span className="inline-flex items-center gap-1">
                            <SlaBadge state={sla.state} />
                            {sla.atRisk && (
                              <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-800 dark:bg-orange-950 dark:text-orange-300">
                                At risk
                              </span>
                            )}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-3 text-dark-600 dark:text-dark-300">{t.assigneeName ?? "Unassigned"}</td>
                    <td className="px-4 py-3 text-dark-500 dark:text-dark-400">{new Date(t.createdAt).toLocaleDateString()}</td>
                    <td className="px-4 py-3 text-dark-500 dark:text-dark-400">{new Date(t.updatedAt).toLocaleDateString()}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={canBulk ? 12 : 11} className="px-4 py-8 text-center text-dark-500 dark:text-dark-400">
                    No tickets found.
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
    </AppLayout>
  );
}

/**
 * PRD gap-fix (§26 "My Tickets", distinct from the Queue) — a support user's
 * own default view: the same Ticket Queue, pinned to tickets assigned to
 * them. Route-level component so `App.tsx` can mount it at its own path
 * without every caller of `TicketQueuePage` needing to know about the
 * current-user lookup.
 */
export function MyTicketsPage() {
  const currentUserId = useAuthStore((s) => s.user?.id);
  return <TicketQueuePage lockAssigneeId={currentUserId} title="My Tickets" subtitle="Support tickets currently assigned to you" />;
}

/**
 * Round-2 gap-fix (Tier 4 #11) — PRD §32 calls for a distinct "Advanced
 * Search" entry point. The Ticket Queue's own filter bar already covers
 * every field that section lists (Customer, Application, Module, Status,
 * Priority, Severity, Ticket Type, Assigned User, Created Date, Updated
 * Date — Module and Updated Date wired up alongside this, Tier 1 #4), so
 * this is a thin re-titled wrapper around the same component rather than a
 * second implementation — same pattern as `MyTicketsPage` above.
 */
export function AdvancedSearchPage() {
  return <TicketQueuePage title="Advanced Search" subtitle="Search and filter every ticket across every customer, application and module" />;
}

/**
 * Sprint 23 (SLA UI) — the At-Risk queue the development plan's §1.3 calls
 * for. Same "reuse the Queue with a filter preset" pattern as
 * `MyTicketsPage`/`AdvancedSearchPage` above, rather than a second listing
 * implementation — see `worseQueueSlaState`'s doc comment for how "at risk"
 * is derived, and `SLA_AT_RISK_LEAD_MINUTES` (backend
 * support-tickets.repository.ts / frontend slaFormat.ts) for the fixed
 * lead-time judgment call behind it.
 */
export function AtRiskQueuePage() {
  return (
    <TicketQueuePage
      lockSlaStatus="AT_RISK"
      title="At-Risk Tickets"
      subtitle="Tickets whose response or resolution SLA is due within the next hour"
    />
  );
}
