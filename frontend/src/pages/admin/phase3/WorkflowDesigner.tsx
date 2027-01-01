import { useEffect, useState } from "react";
import { Button } from "../../../components/ui/Button";
import { useToast } from "../../../components/ui/Toast";
import { getApiErrorMessage } from "../../../services/api";
import { p3, type Choice, type Json } from "../../../services/phase3.service";
import type { Lookups } from "../../../services/phase3Lookups";
import { usePermission } from "../../../store/auth.store";
import { ConditionBuilder, ticketConditionFields } from "../../../components/phase3/ConditionBuilder";
import { cellClass, Check, Field, inputClass, linkButton, Modal, Select, Table } from "../../../components/phase3/ui";

const PAUSE: Choice[] = [
  { id: "true", name: "Pause" },
  { id: "false", name: "Keep running" },
];
const triState = (v: string) => (v === "" ? null : v === "true");

/** Edits one version's states and transitions. Published versions are shown read-only. */
export function WorkflowDesigner({ workflow, lookups, approvals, onClose }: { workflow: Json; lookups: Lookups; approvals: Choice[]; onClose: () => void }) {
  const toast = useToast();
  const canUpdate = usePermission("WORKFLOW_UPDATE");
  const canPublish = usePermission("WORKFLOW_PUBLISH");
  const [versionId, setVersionId] = useState<string>("");
  const [versions, setVersions] = useState<Json[]>([]);
  const [status, setStatus] = useState("");
  const [definition, setDefinition] = useState<Json | null>(null);
  const [details, setDetails] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);

  const fail = (err: unknown) => toast.show("error", getApiErrorMessage(err, "That did not work"));

  const loadVersions = async (select?: string) => {
    const data = await p3.get<Json>(`/workflows/${workflow.id}`);
    setVersions(data.versions);
    setVersionId(select ?? data.versions.find((v: Json) => v.status === "draft")?.id ?? data.activeVersionId ?? data.versions[0]?.id ?? "");
  };
  useEffect(() => {
    loadVersions().catch(fail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workflow.id]);
  useEffect(() => {
    if (!versionId) return;
    setDefinition(null);
    p3.get<Json>(`/workflows/versions/${versionId}`)
      .then((v) => {
        setStatus(v.status);
        setDefinition(v.definition);
        setDirty(false);
      })
      .catch(fail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [versionId]);

  const draft = status === "draft";
  const editable = draft && canUpdate;
  const statusName = (id: string) => lookups.statuses.find((s) => s.id === id)?.name ?? "Unknown status";

  const change = (patch: Json) => {
    setDefinition((d) => ({ ...d!, ...patch }));
    setDirty(true);
  };
  const setState = (i: number, patch: Json) => change({ states: definition!.states.map((s: Json, j: number) => (i === j ? { ...s, ...patch } : s)) });
  const setTransition = (i: number, patch: Json) => change({ transitions: definition!.transitions.map((t: Json, j: number) => (i === j ? { ...t, ...patch } : t)) });

  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    await p3.put(`/workflows/versions/${versionId}`, definition!);
    setDirty(false);
  };

  const stateChoices: Choice[] = definition?.states.map((s: Json) => ({ id: s.statusId, name: statusName(s.statusId) })) ?? [];
  const unused = lookups.statuses.filter((s) => !definition?.states.some((x: Json) => x.statusId === s.id));
  const selected = details !== null ? definition?.transitions[details] : null;

  return (
    <Modal
      wide
      title={`Workflow: ${workflow.workflowName}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          {!versions.some((v) => v.status === "draft") && canUpdate && (
            <Button
              variant="secondary"
              loading={busy}
              onClick={() =>
                void act(async () => {
                  const created = await p3.post<Json>(`/workflows/${workflow.id}/versions`);
                  await loadVersions(created.id ?? created.versions?.[0]?.id);
                })
              }
            >
              New draft version
            </Button>
          )}
          {editable && (
            <>
              <Button variant="secondary" loading={busy} onClick={() => void act(async () => { await save(); toast.show("success", "Draft saved"); })}>
                Save draft
              </Button>
              <Button
                variant="secondary"
                loading={busy}
                onClick={() =>
                  void act(async () => {
                    await save();
                    const result = await p3.post<Json>(`/workflows/versions/${versionId}/validate`);
                    toast.show(result.valid ? "success" : "error", result.valid ? "The draft is valid" : result.errors.join("; "));
                  })
                }
              >
                Validate
              </Button>
              {canPublish && (
                <Button
                  loading={busy}
                  onClick={() =>
                    void act(async () => {
                      await save();
                      await p3.post(`/workflows/versions/${versionId}/publish`);
                      toast.show("success", "Published. Tickets already running keep their own version.");
                      await loadVersions(versionId);
                      setStatus("published");
                    })
                  }
                >
                  Publish
                </Button>
              )}
            </>
          )}
        </>
      }
    >
      <Field label="Version">
        <Select
          value={versionId}
          onChange={setVersionId}
          options={versions.map((v) => ({ id: v.id, name: `Version ${v.versionNumber} (${v.status})` }))}
        />
      </Field>
      {!draft && definition && <p className="text-sm text-dark-500">This version is published and cannot change. Create a new draft to edit.</p>}
      {dirty && <p className="text-sm text-amber-700 dark:text-amber-300">Unsaved changes.</p>}
      {!definition ? (
        <p className="text-sm text-dark-500">Loading…</p>
      ) : (
        <>
          <Check label="Authorized users may override this workflow" checked={definition.allowOverride} disabled={!editable} onChange={(v) => change({ allowOverride: v })} />
          <h3 className="text-sm font-semibold text-dark-900 dark:text-dark-50">Statuses</h3>
          <Table head={["Status", "Start", "End", "Response SLA", "Resolution SLA", ""]}>
            {definition.states.map((s: Json, i: number) => (
              <tr key={s.statusId}>
                <td className={cellClass}>{statusName(s.statusId)}</td>
                <td className={cellClass}>
                  <input type="checkbox" aria-label="Start status" checked={s.isInitial} disabled={!editable} onChange={(e) => setState(i, { isInitial: e.target.checked })} />
                </td>
                <td className={cellClass}>
                  <input type="checkbox" aria-label="End status" checked={s.isTerminal} disabled={!editable} onChange={(e) => setState(i, { isTerminal: e.target.checked })} />
                </td>
                <td className={cellClass}>
                  <Select label="Response SLA" blank="As the status says" value={s.responseSlaPauseOverride == null ? "" : String(s.responseSlaPauseOverride)} disabled={!editable} options={PAUSE} onChange={(v) => setState(i, { responseSlaPauseOverride: triState(v) })} />
                </td>
                <td className={cellClass}>
                  <Select label="Resolution SLA" blank="As the status says" value={s.resolutionSlaPauseOverride == null ? "" : String(s.resolutionSlaPauseOverride)} disabled={!editable} options={PAUSE} onChange={(v) => setState(i, { resolutionSlaPauseOverride: triState(v) })} />
                </td>
                <td className={cellClass}>
                  {editable && (
                    <button
                      type="button"
                      className={linkButton}
                      onClick={() =>
                        change({
                          states: definition.states.filter((_: Json, j: number) => j !== i),
                          transitions: definition.transitions.filter((t: Json) => t.fromStatusId !== s.statusId && t.toStatusId !== s.statusId),
                        })
                      }
                    >
                      Remove
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </Table>
          {editable && unused.length > 0 && (
            <Select label="Add a status" blank="Add a status…" value="" options={unused} onChange={(v) => v && change({ states: [...definition.states, { statusId: v, stateType: "STANDARD", isInitial: false, isTerminal: false, isCustomerVisible: true }] })} />
          )}

          <h3 className="text-sm font-semibold text-dark-900 dark:text-dark-50">Transitions</h3>
          <Table head={["From", "To", "Name", "Rules", ""]}>
            {definition.transitions.map((t: Json, i: number) => (
              <tr key={i}>
                <td className={cellClass}>
                  <Select label="From" value={t.fromStatusId} disabled={!editable} options={stateChoices} onChange={(v) => setTransition(i, { fromStatusId: v })} />
                </td>
                <td className={cellClass}>
                  <Select label="To" value={t.toStatusId} disabled={!editable} options={stateChoices} onChange={(v) => setTransition(i, { toStatusId: v })} />
                </td>
                <td className={cellClass}>
                  <input aria-label="Transition name" className={inputClass} value={t.name} disabled={!editable} onChange={(e) => setTransition(i, { name: e.target.value })} />
                </td>
                <td className={cellClass}>
                  <button type="button" className={linkButton} onClick={() => setDetails(details === i ? null : i)}>
                    {[t.isAutomatic && "automatic", t.customerAvailable && "customer", t.commentRequired && "comment", t.approvalDefinitionId && "approval", t.guard && "condition", !t.isActive && "off"].filter(Boolean).join(", ") || "none"}
                  </button>
                </td>
                <td className={cellClass}>
                  {editable && (
                    <button type="button" className={linkButton} onClick={() => { setDetails(null); change({ transitions: definition.transitions.filter((_: Json, j: number) => j !== i) }); }}>
                      Remove
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </Table>
          {editable && stateChoices.length > 1 && (
            <button
              type="button"
              className={`${linkButton} self-start`}
              onClick={() => change({ transitions: [...definition.transitions, { fromStatusId: stateChoices[0].id, toStatusId: stateChoices[1].id, name: "New step", isActive: true, requiredRoleIds: [], requiredGroupIds: [], requiredFields: [] }] })}
            >
              Add transition
            </button>
          )}

          {selected && (
            <div className="flex flex-col gap-3 rounded-md border border-dark-200 p-3 dark:border-dark-700">
              <p className="text-sm font-semibold text-dark-900 dark:text-dark-50">
                Rules for “{selected.name}” ({statusName(selected.fromStatusId)} → {statusName(selected.toStatusId)})
              </p>
              <div className="flex flex-wrap gap-4">
                <Check label="Enabled" checked={selected.isActive !== false} disabled={!editable} onChange={(v) => setTransition(details!, { isActive: v })} />
                <Check label="Performed automatically by the system" checked={Boolean(selected.isAutomatic)} disabled={!editable} onChange={(v) => setTransition(details!, { isAutomatic: v })} />
                <Check label="Customer may perform it" checked={Boolean(selected.customerAvailable)} disabled={!editable} onChange={(v) => setTransition(details!, { customerAvailable: v })} />
                <Check label="Comment required" checked={Boolean(selected.commentRequired)} disabled={!editable} onChange={(v) => setTransition(details!, { commentRequired: v })} />
              </div>
              <Field label="Approval needed first">
                <Select blank="No approval" value={selected.approvalDefinitionId} disabled={!editable} options={approvals} onChange={(v) => setTransition(details!, { approvalDefinitionId: v || null })} />
              </Field>
              {(["requiredRoleIds", "requiredGroupIds"] as const).map((key) => (
                <Field key={key} label={key === "requiredRoleIds" ? "Only these roles (none selected = any)" : "Only members of these groups (none selected = any)"}>
                  <select
                    multiple
                    className={inputClass}
                    disabled={!editable}
                    value={selected[key] ?? []}
                    onChange={(e) => setTransition(details!, { [key]: Array.from(e.target.selectedOptions, (o) => o.value) })}
                  >
                    {(key === "requiredRoleIds" ? lookups.roles : lookups.groups).map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </Field>
              ))}
              <Field label="Fields that must be filled in" hint="Field names separated by commas, e.g. rootCause, custom.region">
                <input
                  className={inputClass}
                  disabled={!editable}
                  value={(selected.requiredFields ?? []).join(",")}
                  onChange={(e) => setTransition(details!, { requiredFields: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })}
                />
              </Field>
              <div className="flex flex-col gap-1">
                <span className="text-sm font-medium text-dark-700 dark:text-dark-200">Only when</span>
                <ConditionBuilder value={selected.guard} disabled={!editable} fields={ticketConditionFields(lookups)} onChange={(v) => setTransition(details!, { guard: v })} />
              </div>
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
