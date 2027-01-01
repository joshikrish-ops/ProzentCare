import { useState } from "react";
import clsx from "clsx";
import { AppLayout } from "../../layouts/AppLayout";
import { LeveledReferencePanel } from "./config/LeveledReferencePanel";
import { SupportGroupsPanel } from "./supportRouting/SupportGroupsPanel";
import { EscalationRulesPanel } from "./supportRouting/EscalationRulesPanel";
import { supportLevelsService } from "../../services/supportLevels.service";

const TABS = [
  { key: "levels", label: "Support Levels" },
  { key: "groups", label: "Support Groups" },
  { key: "escalation-rules", label: "Escalation Rules" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

/**
 * Sprint 24 (L1/L2/L3) — Support Levels/Groups/Members admin UI. Its own
 * page (not a ConfigurationPage tab) since that page is explicitly scoped
 * to PRD §26.5's five ticket-taxonomy tables, while support routing is a
 * Phase 2 escalation concept (see backend support-levels.module.ts's own
 * doc comment). Support Levels reuses the same `LeveledReferencePanel`
 * Priorities/Severities already use — same shape, different service and
 * permission set (`SUPPORT_LEVEL_*` instead of `CONFIG_*`).
 */
export function SupportRoutingPage() {
  const [tab, setTab] = useState<TabKey>("levels");

  return (
    <AppLayout title="Support Routing" subtitle="L1/L2/L3 support levels, teams, and their members used for ticket escalation">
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

      {tab === "levels" && (
        <LeveledReferencePanel
          service={supportLevelsService}
          label="Support Levels"
          newLabel="New support level"
          noun="support level"
          permissions={{ create: "SUPPORT_LEVEL_CREATE", update: "SUPPORT_LEVEL_UPDATE", delete: "SUPPORT_LEVEL_DELETE" }}
        />
      )}
      {tab === "groups" && <SupportGroupsPanel />}
      {tab === "escalation-rules" && <EscalationRulesPanel />}
    </AppLayout>
  );
}
