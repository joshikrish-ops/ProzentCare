import type { Json } from "../../services/phase3.service";
import { matches } from "./conditions";
import { Check, Field, inputClass, Select } from "./ui";

/** The fields of a published form that apply right now, given the ticket and what has been typed. */
export function shownFields(form: Json | null, facts: Json, values: Json) {
  const all: Json = { ...facts, ...Object.fromEntries(Object.entries(values).map(([k, v]) => [`custom.${k}`, v])) };
  return (form?.sections ?? []).map((section: Json) => ({
    title: section.title,
    fields: section.fields
      .filter((f: Json) => matches(f.visibleWhen, all))
      .map((f: Json) => ({ ...f, disabled: f.readOnly || !matches(f.enabledWhen, all), isRequired: f.required || Boolean(f.requiredWhen && matches(f.requiredWhen, all)) })),
  }));
}

/** What may be submitted: only fields that are shown, editable and touched. */
export function submittableValues(form: Json | null, facts: Json, values: Json): Json {
  const codes = new Set(shownFields(form, facts, values).flatMap((s: Json) => s.fields.filter((f: Json) => !f.disabled).map((f: Json) => f.fieldCode)));
  return Object.fromEntries(Object.entries(values).filter(([k]) => codes.has(k)));
}

export function CustomFieldInputs({ form, facts, values, onChange }: { form: Json | null; facts: Json; values: Json; onChange: (values: Json) => void }) {
  return (
    <>
      {shownFields(form, facts, values).map((section: Json, i: number) =>
        section.fields.length === 0 ? null : (
          <div key={i} className="flex flex-col gap-3">
            {section.title && <h3 className="text-sm font-semibold text-dark-900 dark:text-dark-50">{section.title}</h3>}
            {section.fields.map((f: Json) => (
              <Input key={f.fieldCode} spec={f} value={values[f.fieldCode] ?? f.defaultValue} onChange={(v) => onChange({ ...values, [f.fieldCode]: v })} />
            ))}
          </div>
        ),
      )}
    </>
  );
}

function Input({ spec, value, onChange }: { spec: Json; value: unknown; onChange: (v: unknown) => void }) {
  const field = spec.field;
  const label = spec.isRequired ? `${field.label} *` : field.label;
  const options: string[] = spec.allowedValues?.length ? spec.allowedValues : field.options;
  if (field.fieldType === "checkbox") return <Check label={label} checked={value === true || value === "true"} disabled={spec.disabled} onChange={onChange} />;
  const text = value === undefined || value === null ? "" : String(value);
  return (
    <Field label={label} hint={field.helpText ?? undefined}>
      {field.fieldType === "select" ? (
        <Select blank="Choose…" value={text} disabled={spec.disabled} onChange={onChange} options={options.map((o) => ({ id: o, name: o }))} />
      ) : field.fieldType === "multiselect" ? (
        <select multiple className={inputClass} disabled={spec.disabled} value={Array.isArray(value) ? (value as string[]) : []} onChange={(e) => onChange(Array.from(e.target.selectedOptions, (o) => o.value))}>
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      ) : field.fieldType === "multiline" ? (
        <textarea rows={3} className={inputClass} disabled={spec.disabled} value={text} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input
          className={inputClass}
          disabled={spec.disabled}
          type={field.fieldType === "date" ? "date" : field.fieldType === "datetime" ? "datetime-local" : field.fieldType === "number" || field.fieldType === "decimal" ? "number" : field.fieldType === "url" ? "url" : "text"}
          step={field.fieldType === "decimal" ? "any" : undefined}
          value={field.fieldType === "datetime" ? text.slice(0, 16) : text}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </Field>
  );
}
