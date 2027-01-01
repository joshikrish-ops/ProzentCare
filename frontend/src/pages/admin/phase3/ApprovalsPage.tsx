import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AppLayout } from "../../../layouts/AppLayout";
import { CrudPanel } from "../../../components/phase3/CrudPanel";
import { cellClass, Check, Field, inputClass, linkButton, Modal, Select, Table, Tabs } from "../../../components/phase3/ui";
import { Button } from "../../../components/ui/Button";
import { useToast } from "../../../components/ui/Toast";
import { getApiErrorMessage } from "../../../services/api";
import { p3, type Json } from "../../../services/phase3.service";
import { EMPTY_LOOKUPS, loadLookups, type Lookups } from "../../../services/phase3Lookups";
import { useAuthStore, usePermission } from "../../../store/auth.store";

type Tab = "inbox" | "definitions" | "delegations";
const when = (value?: string | null) => (value ? new Date(value).toLocaleString() : "—");
const numberOrNull = (v: string) => (v ? Number(v) : null);

export function ApprovalsPage() {
  const canDefine = usePermission("WORKFLOW_VIEW");
  const canDelegate = usePermission("APPROVAL_DELEGATE");
  const [tab, setTab] = useState<Tab>("inbox");
  const [lookups, setLookups] = useState<Lookups>(EMPTY_LOOKUPS);
  useEffect(() => {
    void loadLookups().then(setLookups);
  }, []);
  const tabs: { key: Tab; label: string }[] = [
    { key: "inbox", label: "Waiting for me" },
    ...(canDefine ? [{ key: "definitions" as const, label: "Approval types" }] : []),
    ...(canDelegate ? [{ key: "delegations" as const, label: "Delegation" }] : []),
  ];
  return (
    <AppLayout title="Approvals" subtitle="Decisions waiting for you, and who approves what">
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === "inbox" && <Inbox />}
      {tab === "definitions" && <Definitions lookups={lookups} />}
      {tab === "delegations" && <Delegations lookups={lookups} />}
    </AppLayout>
  );
}

function Inbox() {
  const toast = useToast();
  const canDecide = usePermission("APPROVAL_DECIDE");
  const [rows, setRows] = useState<Json[] | null>(null);
  const [open, setOpen] = useState<Json | null>(null);
  const [comment, setComment] = useState("");

  const load = useCallback(() => {
    p3.get<Json[]>("/approvals")
      .then(setRows)
      .catch((err) => {
        setRows([]);
        toast.show("error", getApiErrorMessage(err, "Failed to load approvals"));
      });
  }, [toast]);
  useEffect(load, [load]);

  const decide = async (path: string, done: string) => {
    try {
      await p3.post(`/approvals/${open!.approvalId}/${path}`, { comment: comment || undefined });
      toast.show("success", done);
      setOpen(null);
      load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Could not record the decision"));
    }
  };

  return (
    <>
      <Table head={["Ticket", "Customer", "Approval", "Due", ""]} empty={rows === null ? "Loading…" : rows.length === 0 && "Nothing is waiting for you."}>
        {rows?.map((r) => (
          <tr key={r.approvalId}>
            <td className={cellClass}>
              <Link className={linkButton} to={`/admin/tickets/${r.customerId}/${r.ticketId}`}>
                {r.ticketNumber}
              </Link>
            </td>
            <td className={cellClass}>{r.customerName}</td>
            <td className={cellClass}>
              {r.approvalName}
              {r.delegated && " (delegated to you)"}
            </td>
            <td className={cellClass}>{when(r.dueAt)}</td>
            <td className={cellClass}>
              {canDecide && (
                <button type="button" className={linkButton} onClick={() => { setComment(""); setOpen(r); }}>
                  Decide
                </button>
              )}
            </td>
          </tr>
        ))}
      </Table>
      {open && (
        <Modal
          title={`${open.approvalName}: ${open.ticketNumber}`}
          onClose={() => setOpen(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setOpen(null)}>
                Cancel
              </Button>
              <Button variant="secondary" onClick={() => void decide("request-changes", "Asked for changes")}>
                Request changes
              </Button>
              <Button variant="danger" onClick={() => void decide("reject", "Rejected")}>
                Reject
              </Button>
              <Button onClick={() => void decide("approve", "Approved")}>Approve</Button>
            </>
          }
        >
          <Field label="Comment">
            <textarea rows={3} className={inputClass} value={comment} onChange={(e) => setComment(e.target.value)} />
          </Field>
        </Modal>
      )}
    </>
  );
}

const APPROVER_TYPES = [
  { id: "user", name: "A person" },
  { id: "role", name: "A role" },
  { id: "group", name: "A support group" },
  { id: "customer", name: "The customer's contact" },
];

function Definitions({ lookups }: { lookups: Lookups }) {
  const canCreate = usePermission("WORKFLOW_CREATE");
  const canEdit = usePermission("WORKFLOW_UPDATE");
  const approvers = (type: string) => (type === "user" ? lookups.users : type === "role" ? lookups.roles : lookups.groups);
  const statusSelect = (v: Json, set: (p: Json) => void, key: string, label: string) => (
    <Field label={label}>
      <Select blank="Leave the status as it is" value={v[key]} onChange={(x) => set({ [key]: x || null })} options={lookups.statuses} />
    </Field>
  );
  return (
    <CrudPanel
      wide
      noun="approval type"
      load={() => p3.get<Json[]>("/approval-definitions")}
      columns={[
        { label: "Name", render: (r) => r.name },
        { label: "Steps", render: (r) => r.steps.map((s: Json) => `${s.stepOrder}. ${s.name}`).join(", ") },
        { label: "Due", render: (r) => (r.dueMinutes ? `${r.dueMinutes} min (${r.calendarBasis})` : "No limit") },
        { label: "State", render: (r) => (r.isActive ? "active" : "off") },
      ]}
      blank={{ name: "", calendarBasis: "24x7", expiryAction: "NOTIFY", commentRequired: false, allowSelfApproval: false, allowDelegation: true, isActive: true, steps: [{ stepOrder: 1, name: "Approval", approverType: "user", approverId: null, minApprovals: 1 }] }}
      canCreate={canCreate}
      canEdit={canEdit}
      save={(v, id) => (id ? p3.put(`/approval-definitions/${id}`, v) : p3.post("/approval-definitions", v))}
      form={(v, set) => {
        const step = (i: number, patch: Json) => set({ steps: v.steps.map((s: Json, j: number) => (i === j ? { ...s, ...patch } : s)) });
        return (
          <>
            <Field label="Name">
              <input className={inputClass} value={v.name} onChange={(e) => set({ name: e.target.value })} />
            </Field>
            <p className="text-sm text-dark-500">Steps with the same number run together. The next number starts when they are all approved.</p>
            {v.steps.map((s: Json, i: number) => (
              <div key={i} className="grid grid-cols-[4rem_1fr_1fr_1fr_5rem_auto] items-end gap-2">
                <Field label="Order">
                  <input type="number" min={1} className={inputClass} value={s.stepOrder} onChange={(e) => step(i, { stepOrder: Number(e.target.value) })} />
                </Field>
                <Field label="Step name">
                  <input className={inputClass} value={s.name} onChange={(e) => step(i, { name: e.target.value })} />
                </Field>
                <Field label="Approver">
                  <Select value={s.approverType} onChange={(x) => step(i, { approverType: x, approverId: null })} options={APPROVER_TYPES} />
                </Field>
                <Field label="Who">
                  {s.approverType === "customer" ? <span className="py-2 text-sm text-dark-500">Ticket's contact</span> : <Select blank="Choose…" value={s.approverId} onChange={(x) => step(i, { approverId: x || null })} options={approvers(s.approverType)} />}
                </Field>
                <Field label="Needed">
                  <input type="number" min={1} className={inputClass} value={s.minApprovals} onChange={(e) => step(i, { minApprovals: Number(e.target.value) })} />
                </Field>
                <button type="button" className={`${linkButton} pb-2`} disabled={v.steps.length === 1} onClick={() => set({ steps: v.steps.filter((_: Json, j: number) => j !== i) })}>
                  Remove
                </button>
              </div>
            ))}
            <button type="button" className={`${linkButton} self-start`} onClick={() => set({ steps: [...v.steps, { stepOrder: v.steps.length + 1, name: "Approval", approverType: "user", approverId: null, minApprovals: 1 }] })}>
              Add step
            </button>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Due after (minutes)">
                <input type="number" min={1} className={inputClass} value={v.dueMinutes ?? ""} onChange={(e) => set({ dueMinutes: numberOrNull(e.target.value) })} />
              </Field>
              <Field label="Remind before due (minutes)">
                <input type="number" min={1} className={inputClass} value={v.reminderMinutes ?? ""} onChange={(e) => set({ reminderMinutes: numberOrNull(e.target.value) })} />
              </Field>
              <Field label="Count time">
                <Select value={v.calendarBasis} onChange={(x) => set({ calendarBasis: x })} options={[{ id: "24x7", name: "Around the clock" }, { id: "business", name: "Business hours" }]} />
              </Field>
              {v.calendarBasis === "business" && (
                <Field label="Business calendar">
                  <Select blank="Choose…" value={v.businessCalendarId} onChange={(x) => set({ businessCalendarId: x || null })} options={lookups.calendars} />
                </Field>
              )}
              <Field label="When it expires">
                <Select value={v.expiryAction} onChange={(x) => set({ expiryAction: x })} options={[{ id: "NOTIFY", name: "Notify" }, { id: "ESCALATE", name: "Tell someone else" }, { id: "REJECT", name: "Reject" }]} />
              </Field>
              {v.expiryAction === "ESCALATE" && (
                <Field label="Person to tell">
                  <Select blank="Choose…" value={v.escalationUserId} onChange={(x) => set({ escalationUserId: x || null })} options={lookups.users} />
                </Field>
              )}
              {statusSelect(v, set, "rejectionStatusId", "On rejection, move to")}
              {statusSelect(v, set, "changesStatusId", "On change request, move to")}
            </div>
            <Check label="A comment is required with every decision" checked={v.commentRequired} onChange={(x) => set({ commentRequired: x })} />
            <Check label="The requester may approve their own request" checked={v.allowSelfApproval} onChange={(x) => set({ allowSelfApproval: x })} />
            <Check label="Approvers may delegate" checked={v.allowDelegation} onChange={(x) => set({ allowDelegation: x })} />
            <Check label="Active" checked={v.isActive} onChange={(x) => set({ isActive: x })} />
          </>
        );
      }}
    />
  );
}

function Delegations({ lookups }: { lookups: Lookups }) {
  const me = useAuthStore((s) => s.user?.id);
  const name = (id: string) => lookups.users.find((u) => u.id === id)?.name ?? (id === me ? "Me" : "Another user");
  return (
    <CrudPanel
      noun="delegation"
      load={() => p3.get<Json[]>("/approval-delegations")}
      columns={[
        { label: "From", render: (r) => name(r.fromUserId) },
        { label: "To", render: (r) => name(r.toUserId) },
        { label: "Starts", render: (r) => when(r.startsAt) },
        { label: "Ends", render: (r) => when(r.endsAt) },
        { label: "Reason", render: (r) => r.reason },
      ]}
      blank={{ toUserId: "", startsAt: "", endsAt: "", reason: "" }}
      canCreate
      canEdit={false}
      save={(v) => p3.post("/approval-delegations", { toUserId: v.toUserId, startsAt: new Date(v.startsAt).toISOString(), endsAt: new Date(v.endsAt).toISOString(), reason: v.reason })}
      actions={(r, run) => (
        <button type="button" className={linkButton} onClick={() => run(() => p3.del(`/approval-delegations/${r.id}`), "Removed")}>
          Remove
        </button>
      )}
      form={(v, set) => (
        <>
          <Field label="Delegate my approvals to">
            <Select blank="Choose…" value={v.toUserId} onChange={(x) => set({ toUserId: x })} options={lookups.users.filter((u) => u.id !== me)} />
          </Field>
          <Field label="From">
            <input type="datetime-local" className={inputClass} value={v.startsAt} onChange={(e) => set({ startsAt: e.target.value })} />
          </Field>
          <Field label="Until">
            <input type="datetime-local" className={inputClass} value={v.endsAt} onChange={(e) => set({ endsAt: e.target.value })} />
          </Field>
          <Field label="Reason">
            <input className={inputClass} value={v.reason} onChange={(e) => set({ reason: e.target.value })} />
          </Field>
        </>
      )}
    />
  );
}
