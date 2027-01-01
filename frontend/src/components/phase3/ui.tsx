import type { ReactNode } from "react";
import clsx from "clsx";
import type { Choice } from "../../services/phase3.service";

export const inputClass = "w-full rounded-md border border-dark-300 bg-white px-3 py-2 text-sm text-dark-900 disabled:opacity-60 dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50";
export const cellClass = "px-3 py-2 text-left align-top text-sm text-dark-700 dark:text-dark-200";

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm font-medium text-dark-700 dark:text-dark-200">
      {label}
      {children}
      {hint && <span className="text-xs font-normal text-dark-500">{hint}</span>}
    </label>
  );
}

export function Select({ value, onChange, options, blank, disabled, label }: { value: string | null | undefined; onChange: (v: string) => void; options: Choice[]; blank?: string; disabled?: boolean; label?: string }) {
  return (
    <select aria-label={label} className={inputClass} value={value ?? ""} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      {blank !== undefined && <option value="">{blank}</option>}
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.name}
        </option>
      ))}
    </select>
  );
}

export function Check({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="flex items-center gap-2 text-sm text-dark-700 dark:text-dark-200">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export function Modal({ title, wide, onClose, children, footer }: { title: string; wide?: boolean; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4" onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={clsx("flex max-h-[90vh] w-full flex-col rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800", wide ? "max-w-5xl" : "max-w-lg")}>
        <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">{title}</h2>
        <div className="mt-4 flex min-h-0 flex-col gap-4 overflow-y-auto pr-1 [&>*]:shrink-0">{children}</div>
        {footer && <div className="mt-4 flex flex-wrap justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

export function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: string | false }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-dark-200 bg-white dark:border-dark-700 dark:bg-dark-900">
      <table className="w-full">
        <thead className="bg-dark-50 dark:bg-dark-800">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-3 py-2 text-left text-sm font-medium text-dark-500">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-dark-100 dark:divide-dark-800">{children}</tbody>
      </table>
      {empty && <p className="px-4 py-6 text-center text-sm text-dark-500">{empty}</p>}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { key: T; label: string }[]; value: T; onChange: (key: T) => void }) {
  return (
    <div className="mb-4 flex flex-wrap gap-1 border-b border-dark-200 dark:border-dark-700">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          onClick={() => onChange(t.key)}
          className={clsx("-mb-px border-b-2 px-3 py-2 text-sm font-medium", value === t.key ? "border-brand-600 text-brand-700 dark:text-brand-300" : "border-transparent text-dark-500")}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export const linkButton = "text-sm font-medium text-brand-600 hover:underline disabled:opacity-50 dark:text-brand-400";
