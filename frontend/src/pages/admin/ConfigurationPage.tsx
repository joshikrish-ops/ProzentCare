import { useState } from "react";
import clsx from "clsx";
import { AppLayout } from "../../layouts/AppLayout";
import { TicketTypesPanel } from "./config/TicketTypesPanel";
import { CategoriesPanel } from "./config/CategoriesPanel";
import { LeveledReferencePanel } from "./config/LeveledReferencePanel";
import { StatusesPanel } from "./config/StatusesPanel";
import { prioritiesService, severitiesService } from "../../services/config.service";

const TABS = [
  { key: "ticket-types", label: "Ticket Types" },
  { key: "categories", label: "Categories" },
  { key: "priorities", label: "Priorities" },
  { key: "severities", label: "Severities" },
  { key: "statuses", label: "Statuses" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

/**
 * PRD §26.5 — one admin screen for the five configurable reference tables
 * a ticket will be filed against from Sprint 5 onward. One page, five
 * tabs, matching how the PRD itself groups them (not five separate nav
 * items) — see backend/src/modules/config/config.routes.ts for the
 * matching API grouping.
 */
export function ConfigurationPage() {
  const [tab, setTab] = useState<TabKey>("ticket-types");

  return (
    <AppLayout title="Configuration" subtitle="Ticket types, categories, priorities, severities and statuses used across every ticket">
      <div className="mb-4 flex gap-1 border-b border-dark-200 dark:border-dark-700">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={clsx(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium",
              tab === t.key
                ? "border-brand-600 text-brand-700 dark:border-brand-400 dark:text-brand-300"
                : "border-transparent text-dark-500 hover:text-dark-900 dark:text-dark-400 dark:hover:text-dark-50",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "ticket-types" && <TicketTypesPanel />}
      {tab === "categories" && <CategoriesPanel />}
      {tab === "priorities" && (
        <LeveledReferencePanel service={prioritiesService} label="Priorities" newLabel="New priority" noun="priority" />
      )}
      {tab === "severities" && (
        <LeveledReferencePanel service={severitiesService} label="Severities" newLabel="New severity" noun="severity" />
      )}
      {tab === "statuses" && <StatusesPanel />}
    </AppLayout>
  );
}
