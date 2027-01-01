import type { TicketSlaDto } from "../../types/ticket";
import { SlaBadge } from "./SlaBadge";
import { SlaCountdown } from "./SlaCountdown";
import { SlaProgressBar } from "./SlaProgressBar";
import { SLA_EVENT_LABEL, formatTimestamp } from "./slaFormat";

interface SlaPanelProps {
  sla: TicketSlaDto | null;
  /** Vendor view: a ticket without an SLA is something to act on, so say so as a warning. */
  warnWhenMissing?: boolean;
}

function Dimension({ label, state, dueAt, completedAt, timeMinutes }: { label: string; state: string; dueAt: string | null; completedAt: string | null; timeMinutes: number }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wide text-dark-400 dark:text-dark-500">{label}</span>
        <SlaBadge state={state} />
      </div>
      <SlaCountdown state={state} dueAt={dueAt} completedAt={completedAt} />
      <SlaProgressBar state={state} dueAt={dueAt} timeMinutes={timeMinutes} />
    </div>
  );
}

/**
 * Sprint 23 (SLA UI, development plan §2's Sprint 23 line) — the ticket
 * detail screen's SLA panel: response/resolution status, a live countdown,
 * a progress bar, and (below) the pause/warning/breach event timeline
 * `SlaPause.reason`'s own doc comment already named this as its consumer.
 * Deliberately reads everything from `TicketDto.sla` (Sprint 23's own
 * backend addition to `composeFullDto`) rather than a separate fetch — one
 * round trip, same as attachments/history/comments already do.
 */
export function SlaPanel({ sla, warnWhenMissing }: SlaPanelProps) {
  if (!sla && warnWhenMissing) {
    return (
      <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
        No SLA is assigned to this ticket, so no response or resolution time is being tracked. Check that an active SLA policy covers its
        customer, application, type, priority and severity.
      </div>
    );
  }
  if (!sla) {
    return (
      <div className="rounded-lg border border-dark-200 bg-dark-50 p-4 text-sm text-dark-500 dark:border-dark-700 dark:bg-dark-800/50 dark:text-dark-400">
        No SLA policy applies to this ticket.
      </div>
    );
  }

  const timelineEntries = [...sla.events].reverse();

  return (
    <div className="rounded-lg border border-dark-200 bg-white p-4 dark:border-dark-700 dark:bg-dark-800">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-dark-900 dark:text-dark-50">SLA — Cycle {sla.cycleNumber}</h3>
        {sla.totalPausedMinutes > 0 && (
          <span className="text-xs text-dark-400 dark:text-dark-500">{sla.totalPausedMinutes}m paused total</span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Dimension label="Response" state={sla.response.state} dueAt={sla.response.dueAt} completedAt={sla.response.completedAt} timeMinutes={sla.response.timeMinutes} />
        <Dimension label="Resolution" state={sla.resolution.state} dueAt={sla.resolution.dueAt} completedAt={sla.resolution.completedAt} timeMinutes={sla.resolution.timeMinutes} />
      </div>

      {timelineEntries.length > 0 && (
        <div className="mt-4 border-t border-dark-100 pt-3 dark:border-dark-700">
          <h4 className="mb-2 text-xs font-medium uppercase tracking-wide text-dark-400 dark:text-dark-500">Timeline</h4>
          <ul className="space-y-1.5">
            {timelineEntries.map((e, i) => (
              <li key={`${e.eventType}-${e.threshold}-${i}`} className="flex items-center justify-between text-xs">
                <span className="text-dark-700 dark:text-dark-200">
                  {SLA_EVENT_LABEL[e.eventType] ?? e.eventType}
                  {e.eventType.endsWith("WARNING") ? ` (${e.threshold}%)` : ""}
                </span>
                <span className="text-dark-400 dark:text-dark-500">{formatTimestamp(e.occurredAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
