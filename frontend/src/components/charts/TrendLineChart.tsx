import { useId, useState } from "react";
import { EmptyChartState } from "./ChartCard";

export interface TrendPoint {
  date: string;
  count: number;
}

const WIDTH = 600;
const HEIGHT = 160;
const PAD_LEFT = 8;
const PAD_RIGHT = 8;
const PAD_TOP = 12;
const PAD_BOTTOM = 24;

function formatDateLabel(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
}

/**
 * Single-series line chart ("Ticket Trend", PRD §29/§30) — a genuine
 * change-over-time job (dataviz's form heuristic), so it's the one chart
 * in this module that's real SVG geometry rather than a div-based bar.
 * Thin 2px line, rounded caps/joins, a light area fill under it (one hue,
 * the same `--chart-series-1` every single-series distribution bar uses —
 * color follows the entity, and there's only one entity here: ticket
 * count), recessive gridlines, and a hover crosshair + tooltip per point
 * (dataviz: "an HTML/SVG chart *is* interactive; ship it by default").
 */
export function TrendLineChart({ data, emptyMessage }: { data: TrendPoint[]; emptyMessage?: string }) {
  const gradientId = useId();
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  if (data.length === 0) return <EmptyChartState message={emptyMessage} />;

  const maxCount = Math.max(...data.map((d) => d.count), 1);
  const innerWidth = WIDTH - PAD_LEFT - PAD_RIGHT;
  const innerHeight = HEIGHT - PAD_TOP - PAD_BOTTOM;

  const points = data.map((d, i) => {
    const x = data.length === 1 ? PAD_LEFT + innerWidth / 2 : PAD_LEFT + (i / (data.length - 1)) * innerWidth;
    const y = PAD_TOP + innerHeight - (d.count / maxCount) * innerHeight;
    return { x, y, ...d };
  });

  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)},${PAD_TOP + innerHeight} L ${points[0].x.toFixed(1)},${PAD_TOP + innerHeight} Z`;

  // Sparse date labels — at most 6, always including the first and last point.
  const labelStep = Math.max(1, Math.ceil(points.length / 6));
  const labeledIndices = new Set<number>();
  for (let i = 0; i < points.length; i += labelStep) labeledIndices.add(i);
  labeledIndices.add(points.length - 1);

  const hovered = hoverIndex !== null ? points[hoverIndex] : null;
  const bandWidth = points.length > 1 ? innerWidth / (points.length - 1) : innerWidth;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="w-full" role="img" aria-label="Ticket count trend over time">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-series-1)" stopOpacity="0.25" />
            <stop offset="100%" stopColor="var(--chart-series-1)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Recessive baseline only — no full gridline grid needed for one series over a short range. */}
        <line
          x1={PAD_LEFT}
          y1={PAD_TOP + innerHeight}
          x2={WIDTH - PAD_RIGHT}
          y2={PAD_TOP + innerHeight}
          stroke="var(--chart-baseline)"
          strokeWidth={1}
        />

        <path d={areaPath} fill={`url(#${gradientId})`} stroke="none" />
        <path d={linePath} fill="none" stroke="var(--chart-series-1)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />

        {hovered && (
          <line x1={hovered.x} y1={PAD_TOP} x2={hovered.x} y2={PAD_TOP + innerHeight} stroke="var(--chart-gridline)" strokeWidth={1} />
        )}
        {points.map((p, i) => (
          <circle
            key={p.date}
            cx={p.x}
            cy={p.y}
            r={hoverIndex === i ? 4 : 2.5}
            fill="var(--chart-series-1)"
            stroke="var(--chart-surface)"
            strokeWidth={1.5}
          />
        ))}

        {points.map((p, i) => (
          <rect
            key={`hit-${p.date}`}
            x={p.x - bandWidth / 2}
            y={PAD_TOP}
            width={bandWidth}
            height={innerHeight}
            fill="transparent"
            onMouseEnter={() => setHoverIndex(i)}
            onMouseLeave={() => setHoverIndex((cur) => (cur === i ? null : cur))}
          />
        ))}

        {points.map((p, i) =>
          labeledIndices.has(i) ? (
            <text
              key={`label-${p.date}`}
              x={p.x}
              y={HEIGHT - 6}
              textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"}
              fontSize={10}
              fill="var(--chart-ink-muted)"
            >
              {formatDateLabel(p.date)}
            </text>
          ) : null,
        )}
      </svg>

      {hovered && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-full rounded-md border border-dark-200 bg-white px-2 py-1 text-xs shadow-sm dark:border-dark-700 dark:bg-dark-800"
          style={{ left: `${(hovered.x / WIDTH) * 100}%`, top: `${(hovered.y / HEIGHT) * 100}%` }}
        >
          <p className="font-medium text-dark-900 dark:text-dark-50">{hovered.count.toLocaleString()} tickets</p>
          <p className="text-dark-500 dark:text-dark-400">{formatDateLabel(hovered.date)}</p>
        </div>
      )}
    </div>
  );
}
