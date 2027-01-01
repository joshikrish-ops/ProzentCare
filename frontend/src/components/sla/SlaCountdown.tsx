import { useEffect, useState } from "react";
import { formatDurationMs, formatTimestamp } from "./slaFormat";

interface SlaCountdownProps {
  state: string;
  dueAt: string | null;
  completedAt: string | null;
}

/** Sprint 23 (SLA UI) — a live "due in Xh Ym" / "overdue by Xh Ym" readout. Ticks on a 30s interval (SLA due dates are minute-grained and the worker itself only evaluates once a minute, so anything finer would be false precision) rather than reading `Date.now()` once at render. */
export function SlaCountdown({ state, dueAt, completedAt }: SlaCountdownProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (completedAt || !dueAt) return;
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, [dueAt, completedAt]);

  if (completedAt) {
    return <span className="text-sm text-dark-500 dark:text-dark-400">at {formatTimestamp(completedAt)}</span>;
  }
  if (state === "PAUSED") {
    return <span className="text-sm text-yellow-700 dark:text-yellow-400">Clock paused</span>;
  }
  if (!dueAt) {
    return <span className="text-sm text-dark-400 dark:text-dark-500">—</span>;
  }

  const remainingMs = new Date(dueAt).getTime() - now.getTime();
  const overdue = remainingMs < 0;

  return (
    <span className={`text-sm font-medium ${overdue ? "text-red-600 dark:text-red-400" : "text-dark-700 dark:text-dark-200"}`}>
      {overdue ? `Overdue by ${formatDurationMs(remainingMs)}` : `Due in ${formatDurationMs(remainingMs)}`}
    </span>
  );
}
