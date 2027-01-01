import type { ReactNode } from "react";
import { Button } from "./Button";

export interface DetailField {
  label: string;
  value: ReactNode;
}

interface ViewDetailsModalProps {
  open: boolean;
  title: string;
  fields: DetailField[];
  onClose: () => void;
}

/**
 * Read-only "View details" modal used by every admin list page's Actions
 * column (see dev-standards skill: this is the shared pattern, not a
 * per-page reimplementation). Shows every field a row's edit form doesn't
 * — audit fields like id/createdAt/updatedAt included — since the point of
 * "view" versus the table row is seeing the *whole* record at once.
 */
export function ViewDetailsModal({ open, title, fields, onClose }: ViewDetailsModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4" role="dialog" aria-modal="true" aria-labelledby="view-details-title">
      <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
        <h2 id="view-details-title" className="text-base font-semibold text-dark-900 dark:text-dark-50">
          {title}
        </h2>
        <dl className="mt-4 flex max-h-[60vh] flex-col gap-3 overflow-y-auto">
          {fields.map((field) => (
            <div key={field.label} className="flex flex-col gap-0.5">
              <dt className="text-xs font-medium uppercase tracking-wide text-dark-400 dark:text-dark-500">{field.label}</dt>
              <dd className="text-sm text-dark-900 dark:text-dark-50">
                {field.value === null || field.value === undefined || field.value === "" ? "—" : field.value}
              </dd>
            </div>
          ))}
        </dl>
        <div className="mt-6 flex justify-end">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
