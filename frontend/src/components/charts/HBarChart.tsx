import { EmptyChartState } from "./ChartCard";

export interface HBarDatum {
  key: string;
  label: string;
  count: number;
  /** A `--chart-*` CSS custom property reference, or any valid CSS color. Defaults to the single categorical hue (`--chart-series-1`) when omitted — see dashboards pages for when a caller assigns something else (a sequential ramp for priority/severity rank, the status palette for ticket aging). */
  color?: string;
}

/**
 * A horizontal bar per category — used for every "distribution" chart on
 * both dashboards (status/priority/severity/application/engineer
 * workload/aging). One shape, callers only vary the color per dataviz's
 * "color follows the entity" rule (see each usage site).
 *
 * Mark spec (dataviz skill): thin track (8px), 4px rounded bar end
 * anchored to the start, value written as a direct label at the bar's end
 * rather than a separate axis — a single-series bar-by-category chart
 * needs no legend box, the chart title already names what's being counted.
 * A native `title` attribute plus a hover background wash stands in for a
 * full custom tooltip, proportionate to how much this chart needs one (the
 * direct label already shows the exact value at rest).
 */
export function HBarChart({ data, emptyMessage }: { data: HBarDatum[]; emptyMessage?: string }) {
  if (data.length === 0) return <EmptyChartState message={emptyMessage} />;

  const max = Math.max(...data.map((d) => d.count), 1);

  return (
    <div className="space-y-2.5">
      {data.map((d) => (
        <div key={d.key} className="group" title={`${d.label}: ${d.count.toLocaleString()}`}>
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="truncate text-dark-700 dark:text-dark-300">{d.label}</span>
            <span className="tabular-nums text-dark-500 dark:text-dark-400">{d.count.toLocaleString()}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-dark-100 dark:bg-dark-800">
            <div
              className="h-full rounded-full transition-[width] group-hover:opacity-80"
              style={{ width: `${Math.max((d.count / max) * 100, d.count > 0 ? 3 : 0)}%`, backgroundColor: d.color ?? "var(--chart-series-1)" }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
