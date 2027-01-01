/**
 * Priority/severity are the two ordinal dimensions in this app (PRD §11/
 * §12's `level` field — 1 is most severe) — everywhere else on this
 * dashboard, a distribution bar's color carries no meaning beyond "one
 * consistent series" (see HBarChart's doc comment), but for these two the
 * data itself has a genuine order worth showing, so bars are colored from
 * the dataviz skill's fixed, never-themed status palette by rank rather
 * than all one flat hue. Never keyed off a hardcoded `code`/`name` — takes
 * whatever `level` the admin has configured, so a re-ordered or expanded
 * priority/severity list degrades to the neutral series hue past the
 * fourth rank instead of breaking.
 */
const RANK_COLORS = ["var(--chart-status-critical)", "var(--chart-status-serious)", "var(--chart-status-warning)", "var(--chart-status-good)"];

export function colorForLevel(level: number, sortedLevels: number[]): string {
  const rank = sortedLevels.indexOf(level);
  if (rank < 0 || rank >= RANK_COLORS.length) return "var(--chart-series-1)";
  return RANK_COLORS[rank];
}

/**
 * `HBarChart`'s generic distributions sort by count descending (no
 * inherent order in "which status/application/engineer has more
 * tickets"), but priority/severity are ordinal — reading them
 * most-severe-first is what makes the color ramp above legible as a ramp
 * rather than a coincidence. Ties in count would otherwise leave the
 * order to object-insertion happenstance.
 */
export function sortByRank<T extends { key: string }>(slices: T[], levelById: Map<string, number>): T[] {
  return [...slices].sort((a, b) => (levelById.get(a.key) ?? 99) - (levelById.get(b.key) ?? 99));
}

/**
 * Sprint 26 (Dashboards) — an SLA compliance-rate KPI reuses the exact same
 * fixed status palette every other toned KPI/badge already does (`KpiCard`'s
 * `tone` prop, `SlaBadge`'s color-coded pill), never a bespoke gradient.
 * `null` (no terminal-state cycles yet in the filtered window — see
 * `SlaDashboardKpis`'s own doc comment) stays neutral rather than reading as
 * either good or bad. Shared by `DashboardPage.tsx` (Support/Admin) and
 * `CustomerDashboardPage.tsx` so the same percentage always maps to the same
 * color everywhere in the app.
 */
export function complianceTone(percent: number | null): "neutral" | "good" | "warning" | "critical" {
  if (percent === null) return "neutral";
  if (percent >= 90) return "good";
  if (percent >= 75) return "warning";
  return "critical";
}
