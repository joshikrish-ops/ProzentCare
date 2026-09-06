import { AlertTriangle } from "lucide-react";
import { Button } from "./Button";

interface ConfirmDeleteModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * The only way a destructive action gets confirmed in this app —
 * dev-standards "Read this first" #4: never `window.confirm()`. Prozent
 * had this component but only 3 files used it against 9+ using
 * `window.confirm()`; the intent here is that this is the *only* path,
 * from the first delete/deactivate action built.
 */
export function ConfirmDeleteModal({
  open,
  title,
  description,
  confirmLabel = "Delete",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDeleteModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4" role="dialog" aria-modal="true" aria-labelledby="confirm-delete-title">
      <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-red-100 dark:bg-red-950">
            <AlertTriangle className="size-5 text-red-600 dark:text-red-400" aria-hidden />
          </div>
          <div>
            <h2 id="confirm-delete-title" className="text-base font-semibold text-dark-900 dark:text-dark-50">
              {title}
            </h2>
            <p className="mt-1 text-sm text-dark-500 dark:text-dark-400">{description}</p>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={onCancel} disabled={loading}>
            Cancel
          </Button>
          <Button variant="danger" onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
