import { useEffect, useState } from "react";
import { p3, type Json } from "../../services/phase3.service";
import { usePermission } from "../../store/auth.store";

/** Names active statuses that no published workflow uses, so a ticket can never be moved to them. */
export function UnusedStatusesNote({ refreshKey }: { refreshKey: unknown }) {
  const canView = usePermission("WORKFLOW_VIEW");
  const [names, setNames] = useState<string[]>([]);

  useEffect(() => {
    if (!canView) return;
    (async () => {
      const [workflows, statuses] = await Promise.all([p3.get<Json[]>("/workflows"), p3.get<Json>("/config/statuses", { page: 1, pageSize: 100 })]);
      const versions = await Promise.all(workflows.filter((w) => w.activeVersionId && w.status === "active").map((w) => p3.get<Json>(`/workflows/versions/${w.activeVersionId}`)));
      const used = new Set(versions.flatMap((v) => v.definition.states.map((s: Json) => s.statusId)));
      setNames(statuses.items.filter((s: Json) => s.status !== "inactive" && !used.has(s.id)).map((s: Json) => s.name));
    })().catch(() => setNames([]));
  }, [canView, refreshKey]);

  if (!names.length) return null;
  return (
    <p className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
      Not in any active workflow: {names.join(", ")}. Tickets cannot move to these until a workflow includes them.
    </p>
  );
}
