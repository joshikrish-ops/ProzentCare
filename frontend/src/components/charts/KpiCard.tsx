import type { LucideIcon } from "lucide-react";
import clsx from "clsx";

/**
 * A stat tile (dataviz skill: "what is the data's job" — a single KPI
 * number's job is a headline, not a plot, so it gets no axes/gridlines at
 * all). `tone` maps to the skill's fixed, never-themed status palette —
 * reserved for genuine state signals (a "Critical"/"Unassigned" count),
 * never reused as a fifth categorical color. Every toned card also carries
 * an icon + the label text itself, per that palette's own rule: a status
 * color never carries meaning alone.
 */
const TONE_CLASSES: Record<"neutral" | "good" | "warning" | "serious" | "critical", string> = {
  neutral: "text-dark-900 dark:text-dark-50",
  good: "text-[var(--chart-status-good)]",
  warning: "text-[var(--chart-status-warning)]",
  serious: "text-[var(--chart-status-serious)]",
  critical: "text-[var(--chart-status-critical)]",
};

export function KpiCard({
  label,
  value,
  icon: Icon,
  tone = "neutral",
  suffix = "",
}: {
  label: string;
  /** Sprint 26 (Dashboards) — `null` renders as "—" rather than a misleading "0" (e.g. an SLA compliance rate with no terminal-state cycles yet to compute a rate from — see `SlaDashboardKpis`'s own doc comment). Every pre-existing call site already only ever passed a real number. */
  value: number | null;
  icon?: LucideIcon;
  tone?: "neutral" | "good" | "warning" | "serious" | "critical";
  /** Appended after the formatted number with no space, e.g. `suffix="%"` for a compliance-rate tile. Defaults to "" so every pre-existing call site (a plain count) renders exactly as before. Not shown when `value` is `null`. */
  suffix?: string;
}) {
  return (
    <div className="rounded-lg border border-dark-200 bg-white p-4 dark:border-dark-700 dark:bg-dark-900">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-dark-500 dark:text-dark-400">{label}</p>
        {Icon && <Icon className={clsx("size-4", TONE_CLASSES[tone])} aria-hidden />}
      </div>
      <p className={clsx("mt-1 text-2xl font-semibold tabular-nums", TONE_CLASSES[tone])}>
        {value === null ? "—" : `${value.toLocaleString()}${suffix}`}
      </p>
    </div>
  );
}
