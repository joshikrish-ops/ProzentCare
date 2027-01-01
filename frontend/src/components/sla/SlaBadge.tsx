import { SLA_STATE_LABEL } from "./slaFormat";

/** Sprint 23 (SLA UI) — same "rounded-full pill, colored bg/text pair, dark-mode variant" convention `TicketQueuePage.tsx`'s `PRIORITY_BADGE` map already established, applied to `SlaState` instead of a priority code. */
const SLA_BADGE_CLASS: Record<string, string> = {
  NOT_STARTED: "bg-dark-100 text-dark-600 dark:bg-dark-800 dark:text-dark-300",
  RUNNING: "bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300",
  PAUSED: "bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-300",
  COMPLETED: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300",
  BREACHED: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  CANCELLED: "bg-dark-100 text-dark-500 dark:bg-dark-800 dark:text-dark-400 line-through",
  NOT_ASSIGNED: "bg-dark-100 text-dark-500 dark:bg-dark-800 dark:text-dark-400",
};

export function SlaBadge({ state }: { state: string }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${SLA_BADGE_CLASS[state] ?? "bg-dark-100 text-dark-600"}`}>
      {SLA_STATE_LABEL[state] ?? state}
    </span>
  );
}
