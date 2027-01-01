import { useEffect, useState } from "react";
import { AppLayout } from "../../../layouts/AppLayout";
import { CrudPanel } from "../../../components/phase3/CrudPanel";
import { ConditionBuilder, ticketConditionFields } from "../../../components/phase3/ConditionBuilder";
import { cellClass, Check, Field, inputClass, linkButton, Select, Table, Tabs } from "../../../components/phase3/ui";
import { LEVELS } from "../../../components/phase3/CreateExtras";
import { Button } from "../../../components/ui/Button";
import { useToast } from "../../../components/ui/Toast";
import { getApiErrorMessage } from "../../../services/api";
import { p3, type Choice, type Json } from "../../../services/phase3.service";
import { EMPTY_LOOKUPS, loadLookups, type Lookups } from "../../../services/phase3Lookups";
import { usePermission } from "../../../store/auth.store";

type Tab = "forms" | "fields" | "matrix";

const TYPES: Choice[] = ["text", "multiline", "number", "decimal", "select", "multiselect", "checkbox", "date", "datetime", "url"].map((id) => ({ id, name: id }));
const CONTEXTS: Choice[] = [
  { id: "CREATE", name: "Creating a ticket" },
  { id: "UPDATE", name: "Editing a ticket" },
  { id: "TRANSITION", name: "Changing status" },
  { id: "CLOSURE", name: "Resolving or closing" },
];
const SCOPE = [
  { key: "customerId", label: "Customer", from: "customers" },
  { key: "applicationId", label: "Application", from: "applications" },
  { key: "ticketTypeId", label: "Ticket type", from: "ticketTypes" },
  { key: "categoryId", label: "Category", from: "categories" },
] as const;

export function FormsPage() {
  const canForms = usePermission("FORM_VIEW");
  const canMatrix = usePermission("PRIORITY_MATRIX_MANAGE");
  const [tab, setTab] = useState<Tab>(canForms ? "forms" : "matrix");
  const [lookups, setLookups] = useState<Lookups>(EMPTY_LOOKUPS);
  useEffect(() => {
    void loadLookups().then(setLookups);
  }, []);
  const tabs: { key: Tab; label: string }[] = [
    ...(canForms ? [{ key: "forms" as const, label: "Forms" }, { key: "fields" as const, label: "Custom fields" }] : []),
    ...(canMatrix ? [{ key: "matrix" as const, label: "Priority matrix" }] : []),
  ];
  return (
    <AppLayout title="Forms and Fields" subtitle="Extra ticket information, and how impact and urgency set priority">
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === "forms" && <Forms lookups={lookups} />}
      {tab === "fields" && <Fields />}
      {tab === "matrix" && <Matrix lookups={lookups} />}
    </AppLayout>
  );
}

function Fields() {
  const canCreate = usePermission("FORM_CREATE");
  const canEdit = usePermission("FORM_UPDATE");
  return (
    <CrudPanel
      noun="custom field"
      load={() => p3.get<Json[]>("/custom-fields")}
      columns={[
        { label: "Label", render: (r) => r.label },
        { label: "Code", render: (r) => r.code },
        { label: "Type", render: (r) => r.fieldType },
        { label: "Customers", render: (r) => (r.customerVisible ? (r.customerEditable ? "see and edit" : "see only") : "hidden") },
        { label: "State", render: (r) => (r.isActive ? "active" : "off") },
      ]}
      blank={{ code: "", label: "", fieldType: "text", options: [], helpText: "", customerVisible: true, customerEditable: true, isActive: true, maxLength: null }}
      canCreate={canCreate}
      canEdit={canEdit}
      save={(v, id) => {
        const body = { ...v, options: v.options.map((o: string) => o.trim()).filter(Boolean), helpText: v.helpText || null };
        return id ? p3.put(`/custom-fields/${id}`, body) : p3.post("/custom-fields", body);
      }}
      form={(v, set) => (
        <>
          <Field label="Label">
            <input className={inputClass} value={v.label} onChange={(e) => set({ label: e.target.value })} />
          </Field>
          <Field label="Code" hint="Lower-case letters, digits and _. Cannot change later.">
            <input className={inputClass} disabled={Boolean(v.id)} value={v.code} onChange={(e) => set({ code: e.target.value })} />
          </Field>
          <Field label="Type">
            <Select disabled={Boolean(v.id)} value={v.fieldType} onChange={(x) => set({ fieldType: x })} options={TYPES} />
          </Field>
          {(v.fieldType === "select" || v.fieldType === "multiselect") && (
            <Field label="Choices" hint="One per line">
              <textarea rows={4} className={inputClass} value={v.options.join("\n")} onChange={(e) => set({ options: e.target.value.split("\n") })} />
            </Field>
          )}
          <Field label="Help text">
            <input className={inputClass} value={v.helpText ?? ""} onChange={(e) => set({ helpText: e.target.value })} />
          </Field>
          <Check label="Customers can see it" checked={v.customerVisible} onChange={(x) => set({ customerVisible: x })} />
          <Check label="Customers can fill it in" checked={v.customerEditable} onChange={(x) => set({ customerEditable: x })} />
          <Check label="Active" checked={v.isActive} onChange={(x) => set({ isActive: x })} />
        </>
      )}
    />
  );
}

function Forms({ lookups }: { lookups: Lookups }) {
  const canCreate = usePermission("FORM_CREATE");
  const canEdit = usePermission("FORM_UPDATE");
  const canPublish = usePermission("FORM_PUBLISH");
  const [catalogue, setCatalogue] = useState<Json[]>([]);
  useEffect(() => {
    p3.get<Json[]>("/custom-fields").then(setCatalogue).catch(() => setCatalogue([]));
  }, []);
  const conditionFields = ticketConditionFields(
    lookups,
    catalogue.map((f) => ({ id: `custom.${f.code}`, name: `Field: ${f.label}`, options: f.options?.length ? f.options.map((o: string) => ({ id: o, name: o })) : undefined })),
  );
  return (
    <CrudPanel
      wide
      noun="form"
      load={() => p3.get<Json[]>("/ticket-forms")}
      columns={[
        { label: "Name", render: (r) => r.name },
        { label: "Used when", render: (r) => CONTEXTS.find((c) => c.id === r.context)?.name },
        {
          label: "Applies to",
          render: (r) =>
            SCOPE.filter((s) => r[s.key])
              .map((s) => lookups[s.from].find((o) => o.id === r[s.key])?.name ?? "?")
              .join(", ") || "Everything",
        },
        { label: "State", render: (r) => `${r.status}${r.activeVersionNumber ? ` v${r.activeVersionNumber}` : ""}${r.hasDraft ? " + draft" : ""}` },
      ]}
      blank={{ name: "", code: "", context: "CREATE", customerId: null, applicationId: null, ticketTypeId: null, categoryId: null, definition: { sections: [{ title: "Additional information", fields: [] }] } }}
      toForm={(r) => ({ ...structuredClone(r), status: r.status })}
      canCreate={canCreate}
      canEdit={canEdit}
      save={(v, id) => (id ? p3.put(`/ticket-forms/${id}`, v) : p3.post("/ticket-forms", v))}
      actions={(r, run) =>
        canPublish &&
        r.hasDraft && (
          <button type="button" className={linkButton} onClick={() => run(() => p3.post(`/ticket-forms/${r.id}/publish`), "Published")}>
            Publish
          </button>
        )
      }
      form={(v, set) => {
        const sections: Json[] = v.definition.sections;
        const setSection = (i: number, patch: Json) => set({ definition: { sections: sections.map((s, j) => (i === j ? { ...s, ...patch } : s)) } });
        return (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Name">
                <input className={inputClass} value={v.name} onChange={(e) => set({ name: e.target.value })} />
              </Field>
              <Field label="Code">
                <input className={inputClass} value={v.code} onChange={(e) => set({ code: e.target.value })} />
              </Field>
              <Field label="Used when">
                <Select value={v.context} onChange={(x) => set({ context: x })} options={CONTEXTS} />
              </Field>
              {SCOPE.map((s) => (
                <Field key={s.key} label={s.label}>
                  <Select blank="Any" value={v[s.key]} onChange={(x) => set({ [s.key]: x || null })} options={lookups[s.from]} />
                </Field>
              ))}
              {v.id && (
                <Field label="State">
                  <Select value={v.status} onChange={(x) => set({ status: x })} options={[{ id: "draft", name: "Draft" }, { id: "active", name: "Active" }, { id: "inactive", name: "Off" }]} />
                </Field>
              )}
            </div>
            {sections.map((section, i) => {
              const setField = (k: number, patch: Json) => setSection(i, { fields: section.fields.map((f: Json, j: number) => (k === j ? { ...f, ...patch } : f)) });
              return (
                <div key={i} className="flex flex-col gap-3 rounded-md border border-dark-200 p-3 dark:border-dark-700">
                  <Field label="Section title">
                    <input className={inputClass} value={section.title} onChange={(e) => setSection(i, { title: e.target.value })} />
                  </Field>
                  {section.fields.map((f: Json, k: number) => (
                    <div key={f.fieldCode} className="flex flex-col gap-2 border-t border-dark-100 pt-2 dark:border-dark-800">
                      <div className="flex flex-wrap items-center gap-4">
                        <span className="text-sm font-medium text-dark-900 dark:text-dark-50">{catalogue.find((c) => c.code === f.fieldCode)?.label ?? f.fieldCode}</span>
                        <Check label="Required" checked={f.required} onChange={(x) => setField(k, { required: x })} />
                        <button type="button" className={linkButton} onClick={() => setSection(i, { fields: section.fields.filter((_: Json, j: number) => j !== k) })}>
                          Remove
                        </button>
                      </div>
                      {(["visibleWhen", "requiredWhen"] as const).map((key) => (
                        <details key={key} open={Boolean(f[key])}>
                          <summary className="cursor-pointer text-sm text-dark-500">{key === "visibleWhen" ? "Show only when" : "Require when"}</summary>
                          <ConditionBuilder value={f[key]} fields={conditionFields} onChange={(x) => setField(k, { [key]: x })} />
                        </details>
                      ))}
                    </div>
                  ))}
                  <Select
                    label="Add a field"
                    blank="Add a field…"
                    value=""
                    options={catalogue.filter((c) => c.isActive && !sections.some((s) => s.fields.some((f: Json) => f.fieldCode === c.code))).map((c) => ({ id: c.code, name: c.label }))}
                    onChange={(code) => code && setSection(i, { fields: [...section.fields, { fieldCode: code, required: false }] })}
                  />
                </div>
              );
            })}
            <button type="button" className={`${linkButton} self-start`} onClick={() => set({ definition: { sections: [...sections, { title: "", fields: [] }] } })}>
              Add section
            </button>
            <p className="text-sm text-dark-500">Saving updates the draft. Use Publish to put it into use.</p>
          </>
        );
      }}
    />
  );
}

function Matrix({ lookups }: { lookups: Lookups }) {
  const toast = useToast();
  const [data, setData] = useState<Json | null>(null);
  const [customerId, setCustomerId] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [mapping, setMapping] = useState<Json | null>(null);
  const load = () => p3.get<Json>("/priority-matrix").then(setData).catch((err) => toast.show("error", getApiErrorMessage(err, "Failed to load the matrix")));
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const own = data?.settings.find((s: Json) => (s.customerId ?? "") === customerId);
  useEffect(() => {
    if (!data) return;
    const row = own ?? data.settings.find((s: Json) => !s.customerId);
    setEnabled(row?.enabled ?? false);
    setMapping(structuredClone(row?.mapping ?? data.defaults));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, customerId]);

  const act = async (work: () => Promise<unknown>, done: string) => {
    try {
      await work();
      toast.show("success", done);
      await load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Could not save"));
    }
  };
  // The matrix stores priority codes; lookups only carry names and ids.
  const [priorities, setPriorities] = useState<Choice[]>([]);
  useEffect(() => {
    p3.get<Json>("/config/priorities", { page: 1, pageSize: 100 })
      .then((r) => setPriorities(r.items.map((p: Json) => ({ id: p.code, name: p.name }))))
      .catch(() => setPriorities([]));
  }, []);

  if (!mapping) return <p className="text-sm text-dark-500">Loading…</p>;
  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <Field label="Setting for">
        <Select blank="All customers" value={customerId} onChange={setCustomerId} options={lookups.customers} />
      </Field>
      <Check label="Set priority from impact and urgency" checked={enabled} onChange={setEnabled} />
      <Table head={["Impact \\ Urgency", ...LEVELS.map((l) => l.name)]}>
        {LEVELS.map((impact) => (
          <tr key={impact.id}>
            <td className={cellClass}>{impact.name}</td>
            {LEVELS.map((urgency) => (
              <td key={urgency.id} className={cellClass}>
                <Select
                  label={`${impact.name} impact, ${urgency.name} urgency`}
                  value={mapping[impact.id][urgency.id]}
                  options={priorities}
                  onChange={(code) => setMapping({ ...mapping, [impact.id]: { ...mapping[impact.id], [urgency.id]: code } })}
                />
              </td>
            ))}
          </tr>
        ))}
      </Table>
      <div className="flex gap-2">
        <Button onClick={() => void act(() => p3.put("/priority-matrix", { customerId: customerId || null, enabled, mapping }), "Saved")}>Save</Button>
        {customerId && own && (
          <Button variant="secondary" onClick={() => void act(() => p3.del(`/priority-matrix/${customerId}`), "Removed the customer setting")}>
            Use the setting for all customers
          </Button>
        )}
      </div>
    </div>
  );
}
