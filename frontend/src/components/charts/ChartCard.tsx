import type { ReactNode } from "react";

/** The shared card shell every chart in this module renders inside — title, optional subtitle, and a consistent surface/border so a page of six charts reads as one system. */
export function ChartCard({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-dark-200 bg-white p-4 dark:border-dark-700 dark:bg-dark-900">
      <h3 className="text-sm font-semibold text-dark-900 dark:text-dark-50">{title}</h3>
      {subtitle && <p className="mt-0.5 text-xs text-dark-500 dark:text-dark-400">{subtitle}</p>}
      <div className="mt-3">{children}</div>
    </div>
  );
}

export function EmptyChartState({ message = "No data for the selected filters." }: { message?: string }) {
  return <p className="py-6 text-center text-sm text-dark-400 dark:text-dark-500">{message}</p>;
}
