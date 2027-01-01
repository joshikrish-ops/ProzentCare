import type { Lookups } from "../../services/phase3Lookups";
import type { Choice, Json } from "../../services/phase3.service";
import { inputClass, linkButton, Select } from "./ui";

const OPERATORS: Choice[] = [
  ["equals", "is"], ["notEquals", "is not"], ["contains", "contains"], ["notContains", "does not contain"], ["startsWith", "starts with"], ["endsWith", "ends with"],
  ["greaterThan", "is greater than"], ["lessThan", "is less than"], ["greaterOrEqual", "is at least"], ["lessOrEqual", "is at most"],
  ["isEmpty", "is empty"], ["isNotEmpty", "is not empty"], ["in", "is one of"], ["notIn", "is none of"], ["between", "is between"],
].map(([id, name]) => ({ id, name }));

export interface ConditionField {
  id: string;
  name: string;
  options?: Choice[];
}

export function ticketConditionFields(lookups: Lookups, extra: ConditionField[] = []): ConditionField[] {
  return [
    { id: "customerId", name: "Customer", options: lookups.customers },
    { id: "applicationId", name: "Application", options: lookups.applications },
    { id: "ticketTypeId", name: "Ticket type", options: lookups.ticketTypes },
    { id: "categoryId", name: "Category", options: lookups.categories },
    { id: "priorityId", name: "Priority", options: lookups.priorities },
    { id: "severityId", name: "Severity", options: lookups.severities },
    { id: "statusId", name: "Status", options: lookups.statuses },
    { id: "supportGroupId", name: "Support group", options: lookups.groups },
    { id: "assignedTo", name: "Assignee", options: lookups.users },
    { id: "supportLevel", name: "Support level number" },
    { id: "summary", name: "Summary" },
    { id: "environment", name: "Environment" },
    { id: "usersAffected", name: "Users affected" },
    { id: "impact", name: "Impact" },
    { id: "urgency", name: "Urgency" },
    ...extra,
  ];
}

const LISTS = new Set(["in", "notIn", "between"]);

/** Builds a flat "all of" / "any of" condition. Nested groups made through the API are kept but not edited here. */
export function ConditionBuilder({ value, onChange, fields, disabled }: { value: Json | null | undefined; onChange: (v: Json | null) => void; fields: ConditionField[]; disabled?: boolean }) {
  const mode: "all" | "any" = value?.any ? "any" : "all";
  const rows: Json[] = value ? (value.all ?? value.any ?? [value]) : [];

  if (rows.some((r) => r.all || r.any)) {
    return (
      <div className="text-sm text-dark-500">
        This condition has nested groups: <code className="break-all">{JSON.stringify(value)}</code>{" "}
        {!disabled && (
          <button type="button" className={linkButton} onClick={() => onChange(null)}>
            Clear
          </button>
        )}
      </div>
    );
  }

  const emit = (next: Json[], nextMode = mode) => onChange(next.length ? { [nextMode]: next } : null);
  const set = (i: number, patch: Json) => emit(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <div className="flex flex-col gap-2">
      {rows.length > 1 && (
        <Select label="Match" value={mode} disabled={disabled} onChange={(m) => emit(rows, m as "all" | "any")} options={[{ id: "all", name: "All of these" }, { id: "any", name: "Any of these" }]} />
      )}
      {rows.map((row, i) => {
        const field = fields.find((f) => f.id === row.field);
        const noValue = row.operator === "isEmpty" || row.operator === "isNotEmpty";
        const list = LISTS.has(row.operator);
        return (
          <div key={i} className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2">
            <Select label="Field" value={row.field} disabled={disabled} onChange={(v) => set(i, { field: v, value: "" })} options={field ? fields : [...fields, { id: row.field, name: row.field }]} />
            <Select label="Operator" value={row.operator} disabled={disabled} onChange={(v) => set(i, { operator: v, value: LISTS.has(v) ? [] : "" })} options={OPERATORS} />
            {noValue ? (
              <span />
            ) : field?.options && !list && (row.operator === "equals" || row.operator === "notEquals") ? (
              <Select label="Value" value={String(row.value ?? "")} disabled={disabled} blank="Choose…" onChange={(v) => set(i, { value: v })} options={field.options} />
            ) : field?.options && list ? (
              <select
                aria-label="Values"
                multiple
                className={inputClass}
                disabled={disabled}
                value={Array.isArray(row.value) ? row.value : []}
                onChange={(e) => set(i, { value: Array.from(e.target.selectedOptions, (o) => o.value) })}
              >
                {field.options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            ) : (
              <input
                aria-label="Value"
                className={inputClass}
                disabled={disabled}
                placeholder={list ? "Comma separated" : ""}
                value={Array.isArray(row.value) ? row.value.join(",") : String(row.value ?? "")}
                onChange={(e) => set(i, { value: list ? e.target.value.split(",") : e.target.value })}
              />
            )}
            {!disabled && (
              <button type="button" className={linkButton} onClick={() => emit(rows.filter((_, j) => j !== i))}>
                Remove
              </button>
            )}
          </div>
        );
      })}
      {!disabled && (
        <button type="button" className={`${linkButton} self-start`} onClick={() => emit([...rows, { field: fields[0].id, operator: "equals", value: "" }])}>
          Add condition
        </button>
      )}
      {!rows.length && <p className="text-xs text-dark-500">No conditions: this always applies.</p>}
    </div>
  );
}
