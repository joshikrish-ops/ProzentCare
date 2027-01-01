import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../ui/Button";
import { useToast } from "../ui/Toast";
import { getApiErrorMessage } from "../../services/api";
import { p3, type Json } from "../../services/phase3.service";
import { usePermission } from "../../store/auth.store";
import type { TicketDto } from "../../types/ticket";
import { CustomFieldInputs, submittableValues } from "./CustomFieldInputs";
import { LEVELS } from "./CreateExtras";
import { Check, Field, inputClass, linkButton, Modal, Select } from "./ui";

const card = "rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900";
const title = "text-sm font-semibold text-dark-900 dark:text-dark-50";
const when = (v: string) => new Date(v).toLocaleString();

/** The workflow's own steps for this ticket, with approvals, linked tickets and configured fields. */
export function TicketPhase3Panels({ customerId, ticket, onChanged }: { customerId: string; ticket: TicketDto; onChanged: () => void }) {
  const base = `/support/tickets/${customerId}/${ticket.id}`;
  const toast = useToast();
  const [flow, setFlow] = useState<Json | null>(null);
  const [approvals, setApprovals] = useState<Json[]>([]);
  const canLink = usePermission("TICKET_LINK_MANAGE");
  const canOverride = usePermission("WORKFLOW_OVERRIDE");

  const load = useCallback(() => {
    p3.get<Json>(`${base}/workflow`).then(setFlow).catch(() => setFlow(null));
    p3.get<Json[]>(`${base}/approvals`).then(setApprovals).catch(() => setApprovals([]));
  }, [base]);
  // Reload whenever the ticket changes, since its status and version feed these panels.
  useEffect(load, [load, ticket.version, ticket.statusId]);

  const act = async (work: () => Promise<unknown>, done: string) => {
    try {
      await work();
      toast.show("success", done);
      onChanged();
      load();
      return true;
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "That did not work"));
      load();
      return false;
    }
  };

  return (
    <>
      {flow && <WorkflowPanel flow={flow} base={base} approvals={approvals} canOverride={canOverride && flow.allowOverride} act={act} />}
      {approvals.length > 0 && <ApprovalsPanel approvals={approvals} base={base} act={act} />}
      <LinksPanel customerId={customerId} base={base} canLink={canLink} version={ticket.version} />
      <FieldsPanel customerId={customerId} ticket={ticket} onChanged={onChanged} />
    </>
  );
}

type Act = (work: () => Promise<unknown>, done: string) => Promise<boolean>;

function WorkflowPanel({ flow, base, approvals, canOverride, act }: { flow: Json; base: string; approvals: Json[]; canOverride: boolean; act: Act }) {
  const [chosen, setChosen] = useState<Json | null>(null);
  const [comment, setComment] = useState("");
  const [resolution, setResolution] = useState("");
  const [override, setOverride] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const open = (t: Json) => {
    setComment("");
    setResolution("");
    setOverride(false);
    setChosen(t);
  };
  const submit = async () => {
    const body = { statusId: chosen!.statusId, version: flow.ticketVersion, comment: comment || undefined, resolutionSummary: resolution || undefined, closureReason: comment || undefined, reopenReason: comment || undefined };
    const ok = await act(
      () => (override ? p3.post(`${base}/workflow/override`, { ...body, reason: comment }) : p3.post(`${base}/workflow/transition`, body)),
      `Moved to ${chosen!.statusName}`,
    );
    if (ok) setChosen(null);
  };
  const pending = (t: Json) => approvals.some((a) => a.transitionId === t.transitionId && (a.status === "PENDING" || (a.status === "APPROVED" && !a.consumedAt)));

  return (
    <section className={card}>
      <h2 className={title}>
        Workflow: {flow.workflowName} <span className="font-normal text-dark-500">v{flow.versionNumber}</span>
      </h2>
      <ul className="mt-3 flex flex-col gap-2">
        {flow.availableTransitions.map((t: Json) => (
          <li key={t.transitionId} className="flex flex-wrap items-center gap-3 text-sm text-dark-700 dark:text-dark-200">
            <Button size="sm" variant="secondary" disabled={Boolean(t.blockedReason) && !canOverride} onClick={() => open(t)}>
              {t.name}
            </Button>
            <span>to {t.statusName}</span>
            {t.blockedReason && <span className="text-amber-700 dark:text-amber-300">{t.blockedReason}</span>}
            {t.approvalDefinitionId && !pending(t) && (
              <button type="button" className={linkButton} onClick={() => void act(() => p3.post(`${base}/approvals`, { transitionId: t.transitionId }), "Approval requested")}>
                Request approval
              </button>
            )}
          </li>
        ))}
        {flow.availableTransitions.length === 0 && <li className="text-sm text-dark-500">The workflow has no next step from this status.</li>}
      </ul>
      {flow.history.length > 0 && (
        <button type="button" className={`${linkButton} mt-3`} onClick={() => setShowHistory((v) => !v)}>
          {showHistory ? "Hide" : "Show"} workflow history ({flow.history.length})
        </button>
      )}
      {showHistory && (
        <ul className="mt-2 flex flex-col gap-1 text-sm text-dark-700 dark:text-dark-200">
          {flow.history.map((h: Json) => (
            <li key={h.id}>
              {when(h.createdAt)}: {h.fromStatus ?? "—"} → {h.toStatus} by {h.actorName ?? "system"}
              {h.result !== "SUCCESS" && ` (refused: ${h.detail ?? h.result})`}
              {h.reason && ` — ${h.reason}`}
            </li>
          ))}
        </ul>
      )}
      {chosen && (
        <Modal
          title={`${chosen.name}: to ${chosen.statusName}`}
          onClose={() => setChosen(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setChosen(null)}>
                Cancel
              </Button>
              <Button onClick={() => void submit()}>Confirm</Button>
            </>
          }
        >
          {chosen.blockedReason && <p className="text-sm text-amber-700 dark:text-amber-300">{chosen.blockedReason}</p>}
          <Field label={chosen.commentRequired || override ? "Comment *" : "Comment"}>
            <textarea rows={3} maxLength={500} className={inputClass} value={comment} onChange={(e) => setComment(e.target.value)} />
          </Field>
          <Field label="Resolution summary" hint="Needed when this step resolves the ticket">
            <textarea rows={2} className={inputClass} value={resolution} onChange={(e) => setResolution(e.target.value)} />
          </Field>
          {canOverride && <Check label="Override the workflow rules (your comment is recorded as the reason)" checked={override} onChange={setOverride} />}
        </Modal>
      )}
    </section>
  );
}

function ApprovalsPanel({ approvals, base, act }: { approvals: Json[]; base: string; act: Act }) {
  return (
    <section className={card}>
      <h2 className={title}>Approvals</h2>
      <ul className="mt-3 flex flex-col gap-3 text-sm text-dark-700 dark:text-dark-200">
        {approvals.map((a) => (
          <li key={a.id}>
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-medium">{a.name}</span>
              <span>{a.status.toLowerCase().replace(/_/g, " ")}</span>
              {a.dueAt && <span className="text-dark-500">due {when(a.dueAt)}</span>}
              {a.status === "PENDING" && (
                <button type="button" className={linkButton} onClick={() => void act(() => p3.post(`${base}/approvals/${a.id}/cancel`), "Approval cancelled")}>
                  Cancel request
                </button>
              )}
            </div>
            <p className="text-dark-500">
              Requested by {a.requestedByName}. Approvers: {a.assignments.map((x: Json) => `${x.approverName}${x.status === "DECIDED" ? " ✓" : ""}`).join(", ")}
            </p>
            {a.decisions.map((d: Json) => (
              <p key={d.id}>
                {d.decidedByName}: {d.decision.toLowerCase().replace(/_/g, " ")}
                {d.comment && ` — ${d.comment}`}
              </p>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}

function LinksPanel({ customerId, base, canLink, version }: { customerId: string; base: string; canLink: boolean; version: number }) {
  const toast = useToast();
  const [links, setLinks] = useState<Json>({ items: [], openChildren: 0 });
  const [number, setNumber] = useState("");
  const [relation, setRelation] = useState("related");
  useEffect(() => {
    p3.get<Json>(`${base}/links`).then(setLinks).catch(() => undefined);
  }, [base, version]);
  const change = async (work: () => Promise<Json>) => {
    try {
      setLinks(await work());
      setNumber("");
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Could not change the link"));
    }
  };
  if (!canLink && links.items.length === 0) return null;
  return (
    <section className={card}>
      <h2 className={title}>Linked tickets</h2>
      {links.openChildren > 0 && <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">{links.openChildren} child ticket(s) are still open.</p>}
      <ul className="mt-2 flex flex-col gap-1 text-sm text-dark-700 dark:text-dark-200">
        {links.items.map((l: Json) => (
          <li key={l.id} className="flex flex-wrap items-center gap-3">
            <span className="w-16 text-dark-500">{l.relation}</span>
            <Link className={linkButton} to={`/admin/tickets/${customerId}/${l.ticketId}`}>
              {l.ticketNumber}
            </Link>
            <span>
              {l.summary} ({l.statusName})
            </span>
            {canLink && (
              <button type="button" className={linkButton} onClick={() => void change(() => p3.del<Json>(`${base}/links/${l.id}`))}>
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
      {canLink && (
        <div className="mt-3 flex flex-wrap gap-2">
          <div className="w-40">
            <Select label="Relation" value={relation} onChange={setRelation} options={[{ id: "related", name: "Related" }, { id: "parent", name: "Its parent" }, { id: "child", name: "Its child" }]} />
          </div>
          <input aria-label="Ticket number to link" placeholder="Ticket number" className={`${inputClass} !w-56`} value={number} onChange={(e) => setNumber(e.target.value)} />
          <Button size="sm" variant="secondary" disabledReason={number.trim() ? undefined : "Enter a ticket number"} onClick={() => void change(() => p3.post<Json>(`${base}/links`, { ticketNumber: number, relation }))}>
            Link
          </Button>
        </div>
      )}
    </section>
  );
}

function FieldsPanel({ customerId, ticket, onChanged }: { customerId: string; ticket: TicketDto; onChanged: () => void }) {
  const toast = useToast();
  const canUpdate = usePermission("TICKET_UPDATE");
  const [info, setInfo] = useState<Json | null>(null);
  const [editing, setEditing] = useState<Json | null>(null);

  useEffect(() => {
    const { applicationId, ticketTypeId, categoryId } = ticket;
    p3.get<Json>("/ticket-forms/resolve", { context: "UPDATE", customerId, applicationId, ticketTypeId, ...(categoryId ? { categoryId } : {}) })
      .then(setInfo)
      .catch(() => setInfo(null));
  }, [customerId, ticket]);

  const hasForm = (info?.form?.sections ?? []).some((s: Json) => s.fields.length);
  const matrix = Boolean(info?.priorityMatrixEnabled);
  if (!ticket.customFields.length && !hasForm && !matrix) return null;

  const saved = Object.fromEntries(ticket.customFields.map((f) => [f.code, f.value]));
  const levelName = (v: string | null) => LEVELS.find((l) => l.id === v)?.name ?? "—";
  const save = async () => {
    const values = submittableValues(info?.form ?? null, ticket as unknown as Json, editing!.values);
    try {
      await p3.put(`/support/tickets/${customerId}/${ticket.id}`, {
        ...(Object.keys(values).length ? { customFields: values } : {}),
        ...(matrix ? { impact: editing!.impact || null, urgency: editing!.urgency || null } : {}),
      });
      toast.show("success", "Saved");
      setEditing(null);
      onChanged();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Could not save"));
    }
  };

  return (
    <section className={card}>
      <div className="flex items-center justify-between">
        <h2 className={title}>Additional information</h2>
        {canUpdate && (hasForm || matrix) && (
          <button type="button" className={linkButton} onClick={() => setEditing({ values: saved, impact: ticket.impact ?? "", urgency: ticket.urgency ?? "" })}>
            Edit
          </button>
        )}
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm text-dark-900 dark:text-dark-50">
        {matrix && (
          <>
            <div>
              <dt className="text-dark-500">Impact / urgency</dt>
              <dd>
                {levelName(ticket.impact)} / {levelName(ticket.urgency)}
              </dd>
            </div>
            {ticket.priorityOverrideReason && (
              <div>
                <dt className="text-dark-500">Priority set by hand because</dt>
                <dd>{ticket.priorityOverrideReason}</dd>
              </div>
            )}
          </>
        )}
        {ticket.customFields.map((f) => (
          <div key={f.code}>
            <dt className="text-dark-500">{f.label}</dt>
            <dd>{Array.isArray(f.value) ? f.value.join(", ") : f.value === true ? "Yes" : f.value === false ? "No" : String(f.value ?? "—")}</dd>
          </div>
        ))}
      </dl>
      {editing && (
        <Modal
          title="Additional information"
          onClose={() => setEditing(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button onClick={() => void save()}>Save</Button>
            </>
          }
        >
          {matrix &&
            (["impact", "urgency"] as const).map((key) => (
              <Field key={key} label={key === "impact" ? "Impact" : "Urgency"}>
                <Select blank="Not set" value={editing[key]} onChange={(v) => setEditing({ ...editing, [key]: v })} options={LEVELS} />
              </Field>
            ))}
          <CustomFieldInputs form={info?.form ?? null} facts={ticket as unknown as Json} values={editing.values} onChange={(values) => setEditing({ ...editing, values })} />
        </Modal>
      )}
    </section>
  );
}
