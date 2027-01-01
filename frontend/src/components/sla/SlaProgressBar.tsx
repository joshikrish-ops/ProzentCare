import { elapsedPercent, isTerminalSlaState } from "./slaFormat";

interface SlaProgressBarProps {
  state: string;
  dueAt: string | null;
  timeMinutes: number;
}

/** Sprint 23 (SLA UI) — a thin elapsed-time bar under the countdown, green -> amber -> red as the window narrows. `BREACHED`/`COMPLETED`/`CANCELLED` all render full — there's nothing left to count down, and for `BREACHED` specifically that's the point (the bar should read as "used up its window", not silently reset). */
export function SlaProgressBar({ state, dueAt, timeMinutes }: SlaProgressBarProps) {
  const pct = state === "BREACHED" ? 100 : isTerminalSlaState(state) ? 100 : elapsedPercent(dueAt, timeMinutes, new Date());
  const color =
    state === "BREACHED"
      ? "bg-red-500"
      : state === "COMPLETED"
        ? "bg-green-500"
        : pct >= 90
          ? "bg-red-500"
          : pct >= 60
            ? "bg-yellow-500"
            : "bg-brand-500";

  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-dark-100 dark:bg-dark-700" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full ${color} transition-[width]`} style={{ width: `${pct}%` }} />
    </div>
  );
}
