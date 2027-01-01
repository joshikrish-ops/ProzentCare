import { useState } from "react";
import { Button } from "../ui/Button";
import { supportTicketsService } from "../../services/supportTickets.service";
import { getApiErrorMessage } from "../../services/api";
import type { SupportQueueItemDto, SupportTicketFormOptionsDto } from "../../types/supportTicket";

const selectClass = "rounded-md border border-dark-300 bg-white px-3 py-1.5 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50";

interface Props {
  selected: SupportQueueItemDto[];
  options: SupportTicketFormOptionsDto;
  canAssign: boolean;
  canUpdate: boolean;
  onDone: () => void;
}

type Action = "assignee" | "status" | "priority" | "severity";

/**
 * PRD §70 — applies one change to every selected ticket, through the same
 * per-ticket endpoints (so each is permission-checked, validated and audited
 * individually). Resolving and closing are left to the ticket screen: they
 * need per-ticket details, so they are not safe to do in bulk.
 */
export function BulkActions({ selected, options, canAssign, canUpdate, onDone }: Props) {
  const [action, setAction] = useState<Action | "">("");
  const [value, setValue] = useState("");
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<{ ok: number; failures: string[] } | null>(null);

  const choices: Record<Action, { id: string; name: string }[]> = {
    assignee: options.assignableUsers,
    status: options.statuses.filter((s) => !s.isResolved && !s.isClosed && !s.isInitial && s.code !== "REOPENED"),
    priority: options.priorities,
    severity: options.severities,
  };

  const apply = async () => {
    if (!action || !value) return;
    setRunning(true);
    const failures: string[] = [];
    let ok = 0;
    for (const t of selected) {
      try {
        if (action === "assignee") await supportTicketsService.assign(t.customerId, t.ticketId, value);
        else if (action === "status") await supportTicketsService.changeStatus(t.customerId, t.ticketId, value);
        else if (action === "priority") await supportTicketsService.changePriority(t.customerId, t.ticketId, value);
        else await supportTicketsService.changeSeverity(t.customerId, t.ticketId, value);
        ok += 1;
      } catch (err) {
        failures.push(`${t.ticketNumber}: ${getApiErrorMessage(err, "Update failed")}`);
      }
    }
    setRunning(false);
    setReport({ ok, failures });
    setValue("");
    onDone();
  };

  if (selected.length === 0 && !report) return null;

  return (
    <div className="mb-3 rounded-lg border border-dark-200 bg-white p-3 dark:border-dark-700 dark:bg-dark-900">
      {selected.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-dark-900 dark:text-dark-50">{selected.length} selected</span>
          <select
            aria-label="Bulk action"
            className={selectClass}
            value={action}
            onChange={(e) => {
              setAction(e.target.value as Action | "");
              setValue("");
            }}
          >
            <option value="">Choose an action…</option>
            {canAssign && <option value="assignee">Assign / reassign</option>}
            {canUpdate && <option value="status">Change status</option>}
            {canUpdate && <option value="priority">Change priority</option>}
            {canUpdate && <option value="severity">Change severity</option>}
          </select>
          {action && (
            <select aria-label="New value" className={selectClass} value={value} onChange={(e) => setValue(e.target.value)}>
              <option value="">Select…</option>
              {choices[action].map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          <Button size="sm" loading={running} disabledReason={!value ? "Choose an action and a value" : undefined} onClick={() => void apply()}>
            Apply to {selected.length}
          </Button>
        </div>
      )}
      {report && (
        <div role="status" className="mt-2 text-sm text-dark-600 dark:text-dark-300">
          <p>
            {report.ok} updated{report.failures.length ? `, ${report.failures.length} not updated:` : "."}{" "}
            <button type="button" className="underline" onClick={() => setReport(null)}>
              Dismiss
            </button>
          </p>
          <ul className="list-disc pl-5 text-red-600 dark:text-red-400">
            {report.failures.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
