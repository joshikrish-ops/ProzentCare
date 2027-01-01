import { useEffect, useState } from "react";
import { AppLayout } from "../../../layouts/AppLayout";
import { CrudPanel } from "../../../components/phase3/CrudPanel";
import { Check, Field, inputClass, linkButton, Select, Tabs } from "../../../components/phase3/ui";
import { Button } from "../../../components/ui/Button";
import { useToast } from "../../../components/ui/Toast";
import { getApiErrorMessage } from "../../../services/api";
import { p3, type Choice, type Json } from "../../../services/phase3.service";
import { EMPTY_LOOKUPS, loadLookups, type Lookups } from "../../../services/phase3Lookups";
import { usePermission } from "../../../store/auth.store";
import { WorkflowDesigner } from "./WorkflowDesigner";

const SCOPE = [
  { key: "customerId", label: "Customer", from: "customers" },
  { key: "applicationId", label: "Application", from: "applications" },
  { key: "ticketTypeId", label: "Ticket type", from: "ticketTypes" },
  { key: "categoryId", label: "Category", from: "categories" },
  { key: "priorityId", label: "Priority", from: "priorities" },
  { key: "severityId", label: "Severity", from: "severities" },
] as const;

export function WorkflowsPage() {
  const [tab, setTab] = useState<"workflows" | "autoclose">("workflows");
  const [lookups, setLookups] = useState<Lookups>(EMPTY_LOOKUPS);
  const [approvals, setApprovals] = useState<Choice[]>([]);
  const [designing, setDesigning] = useState<Json | null>(null);
  const [workflows, setWorkflows] = useState<Json[]>([]);
  const [reload, setReload] = useState(0);
  const canCreate = usePermission("WORKFLOW_CREATE");
  const canEdit = usePermission("WORKFLOW_UPDATE");
  const canActivate = usePermission("WORKFLOW_ACTIVATE");
  const canDeactivate = usePermission("WORKFLOW_DEACTIVATE");
  const canArchive = usePermission("WORKFLOW_ARCHIVE");

  useEffect(() => {
    void loadLookups().then(setLookups);
    p3.get<Json[]>("/approval-definitions")
      .then((rows) => setApprovals(rows.map((r) => ({ id: r.id, name: r.name }))))
      .catch(() => setApprovals([]));
  }, []);

  const scopeText = (w: Json) =>
    w.isGlobalDefault
      ? "Everything (default)"
      : SCOPE.filter((s) => w[s.key])
          .map((s) => `${s.label}: ${lookups[s.from].find((o) => o.id === w[s.key])?.name ?? "?"}`)
          .join(", ") || "No scope";

  return (
    <AppLayout title="Workflows" subtitle="Statuses and steps a ticket may follow, and closing resolved tickets">
      <Tabs tabs={[{ key: "workflows", label: "Workflows" }, { key: "autoclose", label: "Auto-close" }]} value={tab} onChange={setTab} />
      {tab === "workflows" ? (
        <CrudPanel
          key={reload}
          noun="workflow"
          load={async () => {
            const rows = await p3.get<Json[]>("/workflows");
            setWorkflows(rows);
            return rows;
          }}
          columns={[
            { label: "Name", render: (w) => w.workflowName },
            { label: "Applies to", render: scopeText },
            { label: "State", render: (w) => w.status },
            { label: "Version", render: (w) => `${w.activeVersionNumber ? `v${w.activeVersionNumber}` : "not published"}${w.draftVersionId ? " + draft" : ""}` },
          ]}
          blank={{ workflowName: "", workflowCode: "", description: "", copyFromWorkflowId: "" }}
          canCreate={canCreate}
          canEdit={canEdit}
          form={(v, set) => (
            <>
              <Field label="Name">
                <input className={inputClass} value={v.workflowName} onChange={(e) => set({ workflowName: e.target.value })} />
              </Field>
              {!v.id && (
                <>
                  <Field label="Code" hint="Letters, numbers, - and _">
                    <input className={inputClass} value={v.workflowCode} onChange={(e) => set({ workflowCode: e.target.value })} />
                  </Field>
                  <Field label="Start from" hint="Copies the statuses and steps of an existing workflow">
                    <Select blank="The default workflow" value={v.copyFromWorkflowId} onChange={(x) => set({ copyFromWorkflowId: x })} options={workflows.map((w) => ({ id: w.id, name: w.workflowName }))} />
                  </Field>
                </>
              )}
              <Field label="Description">
                <input className={inputClass} value={v.description ?? ""} onChange={(e) => set({ description: e.target.value })} />
              </Field>
              {!v.isGlobalDefault &&
                SCOPE.map((s) => (
                  <Field key={s.key} label={s.label}>
                    <Select blank="Any" value={v[s.key]} onChange={(x) => set({ [s.key]: x || null })} options={lookups[s.from]} />
                  </Field>
                ))}
            </>
          )}
          save={(v, id) => {
            const scope = Object.fromEntries(SCOPE.map((s) => [s.key, v[s.key] || null]));
            const base = { workflowName: v.workflowName, description: v.description || null, ...(v.isGlobalDefault ? {} : scope) };
            return id ? p3.put(`/workflows/${id}`, base) : p3.post("/workflows", { ...base, workflowCode: v.workflowCode, copyFromWorkflowId: v.copyFromWorkflowId || undefined });
          }}
          actions={(w, run) => (
            <>
              <button type="button" className={linkButton} onClick={() => setDesigning(w)}>
                Statuses and steps
              </button>
              {w.status !== "active" && w.activeVersionId && canActivate && (
                <button type="button" className={linkButton} onClick={() => run(() => p3.post(`/workflows/${w.id}/activate`), "Activated")}>
                  Activate
                </button>
              )}
              {w.status === "active" && !w.isGlobalDefault && canDeactivate && (
                <button type="button" className={linkButton} onClick={() => run(() => p3.post(`/workflows/${w.id}/deactivate`), "Deactivated")}>
                  Deactivate
                </button>
              )}
              {w.status === "inactive" && !w.isGlobalDefault && canArchive && (
                <button type="button" className={linkButton} onClick={() => run(() => p3.post(`/workflows/${w.id}/archive`), "Archived")}>
                  Archive
                </button>
              )}
            </>
          )}
        />
      ) : (
        <AutoClose lookups={lookups} canEdit={canEdit} />
      )}
      {designing && (
        <WorkflowDesigner
          workflow={designing}
          lookups={lookups}
          approvals={approvals}
          onClose={() => {
            setDesigning(null);
            setReload((n) => n + 1);
          }}
        />
      )}
    </AppLayout>
  );
}

function AutoClose({ lookups, canEdit }: { lookups: Lookups; canEdit: boolean }) {
  const toast = useToast();
  const [rows, setRows] = useState<Json[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [days, setDays] = useState(7);

  const load = () =>
    p3
      .get<Json[]>("/settings/auto-close")
      .then(setRows)
      .catch((err) => toast.show("error", getApiErrorMessage(err, "Failed to load the settings")));
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const own = rows.find((r) => (r.customerId ?? "") === customerId);
  useEffect(() => {
    const row = own ?? rows.find((r) => !r.customerId);
    setEnabled(row?.enabled ?? false);
    setDays(row?.days ?? 7);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId, rows]);

  const act = async (work: () => Promise<unknown>, done: string) => {
    try {
      await work();
      toast.show("success", done);
      await load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Could not save"));
    }
  };

  return (
    <div className="flex max-w-md flex-col gap-4">
      <p className="text-sm text-dark-500">Close tickets that stay Resolved with no customer reply. Off unless you turn it on.</p>
      <Field label="Setting for">
        <Select blank="All customers" value={customerId} onChange={setCustomerId} options={lookups.customers} />
      </Field>
      {customerId && !own && <p className="text-sm text-dark-500">This customer uses the setting for all customers.</p>}
      <Check label="Close resolved tickets automatically" checked={enabled} disabled={!canEdit} onChange={setEnabled} />
      <Field label="Days after resolution">
        <input type="number" min={1} max={365} className={inputClass} value={days} disabled={!canEdit} onChange={(e) => setDays(Number(e.target.value))} />
      </Field>
      {canEdit && (
        <div className="flex gap-2">
          <Button onClick={() => void act(() => p3.put("/settings/auto-close", { customerId: customerId || null, enabled, days }), "Saved")}>Save</Button>
          {customerId && own && (
            <Button variant="secondary" onClick={() => void act(() => p3.del(`/settings/auto-close/${customerId}`), "Removed the customer setting")}>
              Use the setting for all customers
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
