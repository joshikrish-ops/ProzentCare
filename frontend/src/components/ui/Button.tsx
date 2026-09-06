import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Loader2 } from "lucide-react";
import clsx from "clsx";

type Variant = "primary" | "secondary" | "danger" | "ghost";
type Size = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  /**
   * Replaces the hand-typed `disabled + title + opacity-50
   * cursor-not-allowed` triplet the dev-standards skill found repeated at
   * 10+ call sites in Prozent's DefectSettings.tsx. Pass a reason and the
   * button disables itself, dims, and shows the reason as a tooltip — one
   * prop instead of four.
   */
  disabledReason?: string;
  children?: ReactNode;
}

const VARIANT_CLASSES: Record<Variant, string> = {
  primary: "bg-brand-600 text-white hover:bg-brand-700 focus-visible:outline-brand-600 dark:bg-brand-500 dark:hover:bg-brand-600",
  secondary:
    "bg-white text-dark-900 border border-dark-300 hover:bg-dark-50 focus-visible:outline-dark-400 dark:bg-dark-800 dark:text-dark-50 dark:border-dark-600 dark:hover:bg-dark-700",
  danger: "bg-red-600 text-white hover:bg-red-700 focus-visible:outline-red-600",
  ghost: "bg-transparent text-dark-700 hover:bg-dark-100 dark:text-dark-200 dark:hover:bg-dark-800",
};

const SIZE_CLASSES: Record<Size, string> = {
  sm: "text-sm px-2.5 py-1.5 gap-1.5",
  md: "text-sm px-3.5 py-2 gap-2",
  lg: "text-base px-4 py-2.5 gap-2",
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  disabledReason,
  disabled,
  className,
  children,
  title,
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || loading || Boolean(disabledReason);

  return (
    <button
      type="button"
      disabled={isDisabled}
      title={disabledReason ?? title}
      aria-disabled={isDisabled}
      className={clsx(
        "inline-flex items-center justify-center rounded-md font-medium transition-colors",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        isDisabled && "opacity-50 cursor-not-allowed",
        className,
      )}
      {...rest}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
