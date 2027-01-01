import { useState } from "react";
import { Button } from "../ui/Button";
import type { TransitionKind } from "./lifecycle";
import type { StatusChangeDetails } from "../../types/ticket";

interface FieldSpec {
  key: keyof StatusChangeDetails;
  label: string;
  required?: boolean;
  multiline?: boolean;
}

const FIELDS: Record<Exclude<TransitionKind, "move">, FieldSpec[]> = {
  resolve: [
    { key: "resolutionSummary", label: "Resolution summary", required: true, multiline: true },
    { key: "rootCause", label: "Root cause (internal)", multiline: true },
    { key: "correctiveAction", label: "Corrective action (internal)", multiline: true },
    { key: "workaround", label: "Workaround", multiline: true },
    { key: "resolutionVersion", label: "Resolution version" },
  ],
  close: [{ key: "closureReason", label: "Closure reason" }],
  reject: [{ key: "closureReason", label: "Closure reason", required: true }],
  reopen: [{ key: "reopenReason", label: "Reason for reopening", required: true }],
};

const inputClass =
  "rounded-md border border-dark-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50";

interface Props {
  title: string;
  kind: Exclude<TransitionKind, "move">;
  loading: boolean;
  onCancel: () => void;
  onSubmit: (details: StatusChangeDetails) => void;
}

/** Collects what PRD §67/§68 require before a ticket is resolved, closed or reopened. Mount it only while open. */
export function StatusChangeDialog({ title, kind, loading, onCancel, onSubmit }: Props) {
  const [values, setValues] = useState<StatusChangeDetails>({});
  const missing = FIELDS[kind].find((f) => f.required && !values[f.key]?.trim());

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-black/40 px-4 py-8" role="dialog" aria-modal="true" aria-label={title}>
      <div className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
        <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">{title}</h2>
        <div className="mt-4 flex max-h-[60vh] flex-col gap-4 overflow-y-auto pr-1">
          {FIELDS[kind].map((f) => (
            <label key={f.key} className="flex flex-col gap-1 text-sm font-medium text-dark-700 dark:text-dark-200">
              {f.label}
              {f.required ? " *" : ""}
              {f.multiline ? (
                <textarea rows={3} className={inputClass} value={values[f.key] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))} />
              ) : (
                <input maxLength={f.key === "resolutionVersion" ? 100 : 255} className={inputClass} value={values[f.key] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))} />
              )}
            </label>
          ))}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button loading={loading} disabledReason={missing ? `${missing.label} is required` : undefined} onClick={() => onSubmit(values)}>
            Confirm
          </Button>
        </div>
      </div>
    </div>
  );
}
