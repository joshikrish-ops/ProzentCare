import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Plus, Search } from "lucide-react";
import { PortalLayout } from "../../layouts/PortalLayout";
import { Button } from "../../components/ui/Button";
import { Pagination } from "../../components/ui/Pagination";
import { DateRangeFilter } from "../../components/ui/DateRangeFilter";
import { SkeletonTableRows } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { ticketsService } from "../../services/tickets.service";
import { getApiErrorMessage } from "../../services/api";
import type { PaginatedResult } from "../../types/user";
import type { TicketFormOptionsDto, TicketListItemDto } from "../../types/ticket";

const DEFAULT_PAGE_SIZE = 10;

const PRIORITY_BADGE: Record<string, string> = {
  P1: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  P2: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300",
  P3: "bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-300",
  P4: "bg-dark-100 text-dark-600 dark:bg-dark-800 dark:text-dark-300",
};

/** PRD §24.4: search/filter/sort/paginate the customer's own tickets (backend scopes to the caller's tenant store automatically). */
export function TicketsListPage() {
  const toast = useToast();

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [search, setSearch] = useState("");
  const location = useLocation();
  const [applicationId, setApplicationId] = useState("");
  const [priorityId, setPriorityId] = useState("");
  const [severityId, setSeverityId] = useState("");
  // Round-3 gap-fix — PRD §24.4's "Filter" function was missing Status,
  // Ticket Type, and a Created date range, unlike the vendor Queue's
  // equivalent filter bar.
  const [statusId, setStatusId] = useState("");
  const [ticketTypeId, setTicketTypeId] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");
  const [result, setResult] = useState<PaginatedResult<TicketListItemDto> | null>(null);
  const [loading, setLoading] = useState(true);
  const [options, setOptions] = useState<TicketFormOptionsDto | null>(null);

  useEffect(() => {
    ticketsService
      .getFormOptions()
      .then(setOptions)
      .catch(() => setOptions(null));
  }, []);

  const load = async () => {
    setLoading(true);
    try {
      const data = await ticketsService.list({
        page,
        pageSize,
        sortBy: "createdAt",
        sortDir: "DESC",
        search: search || undefined,
        applicationId: applicationId || undefined,
        priorityId: priorityId || undefined,
        severityId: severityId || undefined,
        statusId: statusId || undefined,
        ticketTypeId: ticketTypeId || undefined,
        createdFrom: createdFrom || undefined,
        createdTo: createdTo || undefined,
      });
      setResult(data);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to load tickets"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, search, applicationId, priorityId, severityId, statusId, ticketTypeId, createdFrom, createdTo]);

  const handlePageSizeChange = (size: number) => {
    setPage(1);
    setPageSize(size);
  };

  return (
    <PortalLayout
      title="My Tickets"
      subtitle="Issues you've reported and their status"
      actions={
        <Link to="/portal/tickets/new">
          <Button>
            <Plus className="size-4" /> New Ticket
          </Button>
        </Link>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-dark-400" />
          <input
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search by ticket number or summary"
            autoFocus={Boolean((location.state as { focusSearch?: boolean } | null)?.focusSearch)}
            className="w-full rounded-md border border-dark-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
          />
        </div>
        <select
          value={applicationId}
          onChange={(e) => {
            setPage(1);
            setApplicationId(e.target.value);
          }}
          className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
        >
          <option value="">All applications</option>
          {options?.applications.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <select
          value={priorityId}
          onChange={(e) => {
            setPage(1);
            setPriorityId(e.target.value);
          }}
          className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
        >
          <option value="">All priorities</option>
          {options?.priorities.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select
          value={severityId}
          onChange={(e) => {
            setPage(1);
            setSeverityId(e.target.value);
          }}
          className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
        >
          <option value="">All severities</option>
          {options?.severities.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          value={statusId}
          onChange={(e) => {
            setPage(1);
            setStatusId(e.target.value);
          }}
          className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
        >
          <option value="">All statuses</option>
          {options?.statuses.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          value={ticketTypeId}
          onChange={(e) => {
            setPage(1);
            setTicketTypeId(e.target.value);
          }}
          className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
        >
          <option value="">All ticket types</option>
          {options?.ticketTypes.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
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
          fromLabel="Created from"
          toLabel="Created to"
          variant="compact"
        />
      </div>

      <div className="overflow-hidden rounded-lg border border-dark-200 bg-white dark:border-dark-700 dark:bg-dark-900">
        <table className="w-full min-w-max text-left text-sm">
          <thead className="bg-dark-50 text-dark-500 dark:bg-dark-800 dark:text-dark-400">
            <tr>
              <th className="px-4 py-3 font-medium">Ticket #</th>
              <th className="px-4 py-3 font-medium">Summary</th>
              <th className="px-4 py-3 font-medium">Application</th>
              <th className="px-4 py-3 font-medium">Module</th>
              <th className="px-4 py-3 font-medium">Priority</th>
              <th className="px-4 py-3 font-medium">Severity</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Assigned To</th>
              <th className="px-4 py-3 font-medium">Created</th>
              <th className="px-4 py-3 font-medium">Updated</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dark-100 dark:divide-dark-800">
            {loading ? (
              <SkeletonTableRows rows={5} columns={10} />
            ) : result && result.items.length > 0 ? (
              result.items.map((t) => (
                <tr key={t.id} className="cursor-pointer hover:bg-dark-50 dark:hover:bg-dark-800">
                  <td className="px-4 py-3">
                    <Link to={`/portal/tickets/${t.id}`} className="font-mono text-xs font-medium text-brand-600 hover:underline dark:text-brand-400">
                      {t.ticketNumber}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-dark-900 dark:text-dark-50">
                    <Link to={`/portal/tickets/${t.id}`}>{t.summary}</Link>
                  </td>
                  <td className="px-4 py-3 text-dark-600 dark:text-dark-300">
                    {t.applicationName}
                  </td>
                  <td className="px-4 py-3 text-dark-600 dark:text-dark-300">{t.moduleName ?? "—"}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${PRIORITY_BADGE[t.priorityCode] ?? "bg-dark-100 text-dark-600"}`}>
                      {t.priorityName}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-dark-600 dark:text-dark-300">{t.severityName}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-950 dark:text-brand-300">
                      {t.statusName}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-dark-600 dark:text-dark-300">{t.assignedToName ?? "Unassigned"}</td>
                  <td className="px-4 py-3 text-dark-500 dark:text-dark-400">{new Date(t.createdAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3 text-dark-500 dark:text-dark-400">{new Date(t.updatedAt).toLocaleDateString()}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={10} className="px-4 py-8 text-center text-dark-500 dark:text-dark-400">
                  No tickets found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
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
    </PortalLayout>
  );
}
