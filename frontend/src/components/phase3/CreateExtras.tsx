import { useEffect, useState } from "react";
import type { Choice, Json } from "../../services/phase3.service";
import { CustomFieldInputs, submittableValues } from "./CustomFieldInputs";
import { Field, inputClass, Select } from "./ui";

export const LEVELS: Choice[] = [
  { id: "HIGH", name: "High" },
  { id: "MEDIUM", name: "Medium" },
  { id: "LOW", name: "Low" },
];

export interface ExtrasState {
  form: Json | null;
  matrix: boolean;
  impact: string;
  urgency: string;
  reason: string;
  values: Json;
}

const EMPTY: ExtrasState = { form: null, matrix: false, impact: "", urgency: "", reason: "", values: {} };

/** Custom fields and, where the matrix is on, impact and urgency for a new ticket. */
export function useCreateExtras(load: ((q: Json) => Promise<Json>) | null, scope: Json) {
  const [state, setState] = useState<ExtrasState>(EMPTY);
  const key = load ? JSON.stringify(scope) : "";
  useEffect(() => {
    if (!load || !scope.applicationId || !scope.ticketTypeId) {
      setState((s) => ({ ...s, form: null }));
      return;
    }
    const query = Object.fromEntries(Object.entries(scope).filter(([, v]) => v));
    load(query)
      .then((r) => setState((s) => ({ ...s, form: r.form, matrix: r.priorityMatrixEnabled, values: {} })))
      // A failed lookup leaves the plain form; the server still enforces its rules on submit.
      .catch(() => setState((s) => ({ ...s, form: null, matrix: false })));
    // `key` stands for the loader and scope.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  /** The extra values to send with the ticket. */
  const payload = (facts: Json) => {
    const custom = submittableValues(state.form, facts, state.values);
    return {
      ...(state.matrix && state.impact ? { impact: state.impact } : {}),
      ...(state.matrix && state.urgency ? { urgency: state.urgency } : {}),
      ...(state.matrix && state.reason ? { priorityOverrideReason: state.reason } : {}),
      ...(Object.keys(custom).length ? { customFields: JSON.stringify(custom) } : {}),
    };
  };
  return { state, set: (patch: Partial<ExtrasState>) => setState((s) => ({ ...s, ...patch })), payload };
}

export function CreateExtras({ extras, facts, allowOverride }: { extras: ReturnType<typeof useCreateExtras>; facts: Json; allowOverride: boolean }) {
  const { state, set } = extras;
  const hasFields = (state.form?.sections ?? []).some((s: Json) => s.fields.length);
  if (!state.matrix && !hasFields) return null;
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
      {state.matrix && (
        <>
          <h2 className="text-sm font-semibold text-dark-900 dark:text-dark-50">Impact and urgency</h2>
          <p className="text-sm text-dark-500">These set the priority. You can leave Priority empty.</p>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Impact">
              <Select blank="Choose…" value={state.impact} onChange={(impact) => set({ impact })} options={LEVELS} />
            </Field>
            <Field label="Urgency">
              <Select blank="Choose…" value={state.urgency} onChange={(urgency) => set({ urgency })} options={LEVELS} />
            </Field>
          </div>
          {allowOverride && (
            <Field label="Reason for choosing a different priority" hint="Only needed if you pick a Priority that differs from the matrix">
              <input className={inputClass} value={state.reason} onChange={(e) => set({ reason: e.target.value })} />
            </Field>
          )}
        </>
      )}
      <CustomFieldInputs form={state.form} facts={facts} values={state.values} onChange={(values) => set({ values })} />
    </section>
  );
}
