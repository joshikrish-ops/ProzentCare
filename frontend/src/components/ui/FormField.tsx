import type { InputHTMLAttributes, ReactNode } from "react";
import { AlertCircle } from "lucide-react";
import clsx from "clsx";

interface FormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
  rightElement?: ReactNode;
}

/**
 * Label + input + inline `AlertCircle` error — extracted from the block
 * that was hand-repeated in Prozent's Admin.tsx (dev-standards). Every
 * form in this app uses this instead of re-typing the same markup.
 */
export function FormField({ label, error, hint, rightElement, id, className, ...rest }: FormFieldProps) {
  const inputId = id ?? rest.name;

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className="text-sm font-medium text-dark-700 dark:text-dark-200">
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          className={clsx(
            "w-full rounded-md border px-3 py-2 text-sm shadow-sm",
            "bg-white text-dark-900 dark:bg-dark-800 dark:text-dark-50",
            "focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500",
            error ? "border-red-400" : "border-dark-300 dark:border-dark-600",
            rightElement && "pr-10",
            className,
          )}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${inputId}-error` : undefined}
          {...rest}
        />
        {rightElement && <div className="absolute inset-y-0 right-0 flex items-center pr-3">{rightElement}</div>}
      </div>
      {error ? (
        <p id={`${inputId}-error`} className="flex items-center gap-1 text-sm text-red-600 dark:text-red-400">
          <AlertCircle className="size-3.5" aria-hidden />
          {error}
        </p>
      ) : hint ? (
        <p className="text-sm text-dark-500">{hint}</p>
      ) : null}
    </div>
  );
}
