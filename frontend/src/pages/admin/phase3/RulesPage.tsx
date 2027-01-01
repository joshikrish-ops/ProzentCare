import { useEffect, useState } from "react";
import { AppLayout } from "../../../layouts/AppLayout";
import { CrudPanel } from "../../../components/phase3/CrudPanel";
import { ConditionBuilder, ticketConditionFields } from "../../../components/phase3/ConditionBuilder";
import { Check, Field, inputClass, linkButton, Select, Tabs } from "../../../components/phase3/ui";
import { Button } from "../../../components/ui/Button";
import { useToast } from "../../../components/ui/Toast";
import { getApiErrorMessage } from "../../../services/api";
import { p3, type Choice, type Json } from "../../../services/phase3.service";
import { EMPTY_LOOKUPS, loadLookups, type Lookups } from "../../../services/phase3Lookups";
import { usePermission } from "../../../store/auth.store";

const words = (code: string) => code.charAt(0) + code.slice(1).toLowerCase().replace(/_/g, " ");
const choices = (ids: string[]): Choice[] => ids.map((id) => ({ id, name: words(id) }));

const TRIGGERS = choices([
  "TICKET_CREATED", "TICKET_UPDATED", "STATUS_TRANSITION_REQUESTED", "STATUS_CHANGED", "ASSIGNMENT_CHANGED", "PRIORITY_CHANGED", "SEVERITY_CHANGED",
  "COMMENT_ADDED", "CUSTOMER_RESPONDED", "APPROVAL_REQUESTED", "APPROVAL_COMPLETED", "APPROVAL_REJECTED", "SLA_WARNING", "SLA_BREACHED", "SLA_COMPLETED",
  "TICKET_ESCALATED", "TICKET_RESOLVED", "TICKET_REOPENED", "TICKET_CLOSED",
]);
const ACTIONS: Choice[] = [
  ["set_priority", "Set priority"], ["set_severity", "Set severity"], ["set_category", "Set category"], ["set_ticket_type", "Set ticket type"], ["set_field", "Set a ticket field"],
  ["set_custom_field", "Set a custom field"], ["assign", "Assign"], ["transition", "Change status"], ["request_approval", "Request approval"], ["notify", "Send a notification"],
  ["internal_note", "Add an internal note"], ["sla", "Pause or resume SLA"], ["escalate", "Escalate"], ["audit", "Write to the audit log"],
].map(([id, name]) => ({ id, name }));
const TICKET_FIELDS: Choice[] = [
  { id: "tags", name: "Tags" },
  { id: "businessImpact", name: "Business impact" },
  { id: "usersAffected", name: "Users affected" },
  { id: "environment", name: "Environment" },
  { id: "customerReference", name: "Customer reference" },
];
const BLANK_ACTION: Record<string, Json> = {
  set_field: { field: "tags", value: "" },
  notify: { recipient: "assignee", title: "", message: "" },
  internal_note: { text: "" },
  sla: { operation: "pause" },
  audit: { message: "" },
};

type Tab = "rules" | "routing";

export function RulesPage() {
  const [tab, setTab] = useState<Tab>("rules");
  const [lookups, setLookups] = useState<Lookups>(EMPTY_LOOKUPS);
  useEffect(() => {
    void loadLookups().then(setLookups);
  }, []);
  return (
    <AppLayout title="Rules and Routing" subtitle="Who gets a new ticket, and what happens automatically afterwards">
      <Tabs tabs={[{ key: "rules", label: "Business rules" }, { key: "routing", label: "Routing rules" }]} value={tab} onChange={setTab} />
      {tab === "rules" ? <BusinessRules lookups={lookups} /> : <Routing lookups={lookups} />}
    </AppLayout>
  );
}

function ActionEditor({ action, set, lookups }: { action: Json; set: (patch: Json) => void; lookups: Lookups }) {
  const pick = (key: string, options: Choice[], blank = "Choose…") => <Select label={key} blank={blank} value={action[key]} options={options} onChange={(v) => set({ [key]: v || null })} />;
  const text = (key: string, placeholder: string) => <input aria-label={placeholder} placeholder={placeholder} className={inputClass} value={String(action[key] ?? "")} onChange={(e) => set({ [key]: e.target.value })} />;
  switch (action.type) {
    case "set_priority":
      return pick("priorityId", lookups.priorities);
    case "set_severity":
      return pick("severityId", lookups.severities);
    case "set_category":
      return pick("categoryId", lookups.categories);
    case "set_ticket_type":
      return pick("ticketTypeId", lookups.ticketTypes);
    case "set_field":
      return (
        <>
          {pick("field", TICKET_FIELDS)}
          {text("value", "Value")}
        </>
      );
    case "set_custom_field":
      return (
        <>
          {text("fieldCode", "Field code")}
          {text("value", "Value")}
        </>
      );
    case "assign":
      return (
        <>
          {pick("supportGroupId", lookups.groups, "No group change")}
          {pick("assigneeId", lookups.users, "No person")}
        </>
      );
    case "transition":
    case "request_approval":
      return pick("statusId", lookups.statuses, "To which status…");
    case "escalate":
      return pick("supportGroupId", lookups.groups);
    case "sla":
      return pick("operation", [{ id: "pause", name: "Pause" }, { id: "resume", name: "Resume" }]);
    case "internal_note":
      return text("text", "Note text");
    case "audit":
      return text("message", "Message");
    case "notify":
      return (
        <>
          {pick("recipient", [{ id: "assignee", name: "Assignee" }, { id: "group", name: "Support group" }, { id: "user", name: "A person" }])}
          {action.recipient === "user" && pick("userId", lookups.users)}
          {text("title", "Subject")}
          {text("message", "Message")}
        </>
      );
    default:
      return null;
  }
}

function BusinessRules({ lookups }: { lookups: Lookups }) {
  const canCreate = usePermission("BUSINESS_RULE_CREATE");
  const canEdit = usePermission("BUSINESS_RULE_UPDATE");
  const canActivate = usePermission("BUSINESS_RULE_ACTIVATE");
  const canDeactivate = usePermission("BUSINESS_RULE_DEACTIVATE");
  const toast = useToast();
  const name = (list: Choice[], id: string) => list.find((o) => o.id === id)?.name ?? id;
  return (
    <CrudPanel
      wide
      noun="business rule"
      load={() => p3.get<Json[]>("/business-rules")}
      columns={[
        { label: "Order", render: (r) => r.priorityOrder },
        { label: "Name", render: (r) => r.name },
        { label: "When", render: (r) => name(TRIGGERS, r.triggerEvent) },
        { label: "Then", render: (r) => r.actions.map((a: Json) => name(ACTIONS, a.type)).join(", ") },
        { label: "State", render: (r) => (r.isActive ? "active" : "off") },
      ]}
      blank={{ name: "", triggerEvent: "TICKET_CREATED", customerId: null, applicationId: null, conditions: null, actions: [{ type: "internal_note", text: "" }], priorityOrder: 100, stopProcessing: false }}
      canCreate={canCreate}
      canEdit={canEdit}
      save={async (v, id) => {
        const saved = id ? await p3.put<Json>(`/business-rules/${id}`, v) : await p3.post<Json>("/business-rules", v);
        if (saved.warnings?.length) toast.show("info", saved.warnings.join("; "));
      }}
      actions={(r, run) =>
        r.isActive
          ? canDeactivate && (
              <button type="button" className={linkButton} onClick={() => run(() => p3.post(`/business-rules/${r.id}/deactivate`), "Turned off")}>
                Turn off
              </button>
            )
          : canActivate && (
              <button type="button" className={linkButton} onClick={() => run(() => p3.post(`/business-rules/${r.id}/activate`), "Turned on")}>
                Turn on
              </button>
            )
      }
      form={(v, set) => {
        const setAction = (i: number, next: Json) => set({ actions: v.actions.map((a: Json, j: number) => (i === j ? next : a)) });
        return (
          <>
            <Field label="Name">
              <input className={inputClass} value={v.name} onChange={(e) => set({ name: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="When this happens">
                <Select value={v.triggerEvent} onChange={(x) => set({ triggerEvent: x })} options={TRIGGERS} />
              </Field>
              <Field label="Order" hint="Lower runs first and wins conflicts">
                <input type="number" min={1} className={inputClass} value={v.priorityOrder} onChange={(e) => set({ priorityOrder: Number(e.target.value) })} />
              </Field>
              <Field label="Customer">
                <Select blank="Any" value={v.customerId} onChange={(x) => set({ customerId: x || null })} options={lookups.customers} />
              </Field>
              <Field label="Application">
                <Select blank="Any" value={v.applicationId} onChange={(x) => set({ applicationId: x || null })} options={lookups.applications} />
              </Field>
            </div>
            <span className="text-sm font-medium text-dark-700 dark:text-dark-200">Only when</span>
            <ConditionBuilder value={v.conditions} fields={ticketConditionFields(lookups)} onChange={(x) => set({ conditions: x })} />
            <span className="text-sm font-medium text-dark-700 dark:text-dark-200">Then</span>
            {v.actions.map((a: Json, i: number) => (
              <div key={i} className="flex gap-2">
                <Select label="Action" value={a.type} options={ACTIONS} onChange={(type) => setAction(i, { type, ...(BLANK_ACTION[type] ?? {}) })} />
                <ActionEditor action={a} lookups={lookups} set={(patch) => setAction(i, { ...a, ...patch })} />
                <button type="button" className={linkButton} disabled={v.actions.length === 1} onClick={() => set({ actions: v.actions.filter((_: Json, j: number) => j !== i) })}>
                  Remove
                </button>
              </div>
            ))}
            <button type="button" className={`${linkButton} self-start`} onClick={() => set({ actions: [...v.actions, { type: "internal_note", text: "" }] })}>
              Add action
            </button>
            <Check label="Stop: do not run later rules for the same event" checked={v.stopProcessing} onChange={(x) => set({ stopProcessing: x })} />
          </>
        );
      }}
    />
  );
}

const STRATEGIES: Choice[] = [
  { id: "group", name: "Send to the group queue" },
  { id: "specific", name: "Assign a specific person" },
  { id: "least_loaded", name: "Assign the group member with the fewest open tickets" },
];

function Routing({ lookups }: { lookups: Lookups }) {
  const canCreate = usePermission("BUSINESS_RULE_CREATE");
  const canEdit = usePermission("BUSINESS_RULE_UPDATE");
  const toast = useToast();
  const [settings, setSettings] = useState<Json>({ fallbackGroupId: null, managerUserId: null });
  useEffect(() => {
    p3.get<Json>("/routing-rules/settings").then(setSettings).catch(() => undefined);
  }, []);
  const saveSettings = async () => {
    try {
      await p3.put("/routing-rules/settings", settings);
      toast.show("success", "Saved");
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Could not save"));
    }
  };
  const groupName = (id?: string) => lookups.groups.find((g) => g.id === id)?.name ?? "—";
  return (
    <div className="flex flex-col gap-6">
      <CrudPanel
        wide
        noun="routing rule"
        load={() => p3.get<Json[]>("/routing-rules")}
        columns={[
          { label: "Order", render: (r) => r.priorityOrder },
          { label: "Name", render: (r) => r.name },
          { label: "Sends to", render: (r) => groupName(r.supportGroupId) },
          { label: "How", render: (r) => STRATEGIES.find((s) => s.id === r.strategy)?.name },
          { label: "State", render: (r) => (r.isActive ? "active" : "off") },
        ]}
        blank={{ name: "", priorityOrder: 100, isActive: true, stopProcessing: true, triggerEvents: ["TICKET_CREATED"], conditions: null, businessCalendarId: null, supportGroupId: null, assigneeId: null, strategy: "group", routingReason: "", notify: true }}
        canCreate={canCreate}
        canEdit={canEdit}
        save={(v, id) => (id ? p3.put(`/routing-rules/${id}`, v) : p3.post("/routing-rules", v))}
        actions={(r, run) =>
          canEdit && (
            <button type="button" className={linkButton} onClick={() => run(() => p3.del(`/routing-rules/${r.id}`), "Removed")}>
              Remove
            </button>
          )
        }
        form={(v, set) => (
          <>
            <Field label="Name">
              <input className={inputClass} value={v.name} onChange={(e) => set({ name: e.target.value })} />
            </Field>
            <Field label="Order" hint="Lower is tried first">
              <input type="number" min={1} className={inputClass} value={v.priorityOrder} onChange={(e) => set({ priorityOrder: Number(e.target.value) })} />
            </Field>
            <div className="flex flex-wrap gap-4">
              {["TICKET_CREATED", "TICKET_UPDATED", "STATUS_CHANGED"].map((e) => (
                <Check key={e} label={words(e)} checked={v.triggerEvents.includes(e)} onChange={(on) => set({ triggerEvents: on ? [...v.triggerEvents, e] : v.triggerEvents.filter((x: string) => x !== e) })} />
              ))}
            </div>
            <span className="text-sm font-medium text-dark-700 dark:text-dark-200">Only when</span>
            <ConditionBuilder value={v.conditions} fields={ticketConditionFields(lookups, [{ id: "withinBusinessHours", name: "Within business hours", options: [{ id: "true", name: "Yes" }, { id: "false", name: "No" }] }])} onChange={(x) => set({ conditions: x })} />
            <Field label="Business calendar" hint="Needed only for the business hours condition">
              <Select blank="None" value={v.businessCalendarId} onChange={(x) => set({ businessCalendarId: x || null })} options={lookups.calendars} />
            </Field>
            <Field label="Support group">
              <Select blank="Keep the ticket's group" value={v.supportGroupId} onChange={(x) => set({ supportGroupId: x || null })} options={lookups.groups} />
            </Field>
            <Field label="How to assign">
              <Select value={v.strategy} onChange={(x) => set({ strategy: x, assigneeId: x === "specific" ? v.assigneeId : null })} options={STRATEGIES} />
            </Field>
            {v.strategy === "specific" && (
              <Field label="Person">
                <Select blank="Choose…" value={v.assigneeId} onChange={(x) => set({ assigneeId: x || null })} options={lookups.users} />
              </Field>
            )}
            <Field label="Reason shown in the history">
              <input className={inputClass} value={v.routingReason ?? ""} onChange={(e) => set({ routingReason: e.target.value })} />
            </Field>
            <Check label="Notify the group or person" checked={v.notify} onChange={(x) => set({ notify: x })} />
            <Check label="Stop at this rule" checked={v.stopProcessing} onChange={(x) => set({ stopProcessing: x })} />
            <Check label="Active" checked={v.isActive} onChange={(x) => set({ isActive: x })} />
          </>
        )}
      />
      <div className="flex max-w-md flex-col gap-3">
        <h2 className="text-sm font-semibold text-dark-900 dark:text-dark-50">When no rule can assign a ticket</h2>
        <Field label="Put it in this group">
          <Select blank="None" disabled={!canEdit} value={settings.fallbackGroupId} onChange={(x) => setSettings({ ...settings, fallbackGroupId: x || null })} options={lookups.groups} />
        </Field>
        <Field label="Tell this person">
          <Select blank="Nobody" disabled={!canEdit} value={settings.managerUserId} onChange={(x) => setSettings({ ...settings, managerUserId: x || null })} options={lookups.users} />
        </Field>
        {canEdit && (
          <Button className="self-start" onClick={() => void saveSettings()}>
            Save
          </Button>
        )}
      </div>
    </div>
  );
}
