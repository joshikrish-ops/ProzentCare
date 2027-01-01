const DEFAULT_INPUT_CLASS =
  "rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50";

export interface DateRangeFilterProps {
  from: string;
  to: string;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
  /** Visible label text in "labeled" variant, tooltip text in "compact" variant. Defaults to "From"/"To". */
  fromLabel?: string;
  toLabel?: string;
  /**
   * "labeled" wraps each input in a `<label>` showing `fromLabel`/`toLabel`
   * (Ticket Queue, Audit Log, Reports). "compact" renders bare inputs with
   * `title` tooltips instead (the dashboards' filter bars). Defaults to
   * "labeled".
   */
  variant?: "labeled" | "compact";
  className?: string;
}

/**
 * The one From/To date-range filter every screen uses (dev-standards
 * "Read this first" #2's shared-component rule, applied to date ranges —
 * built once here rather than re-implemented per page). Guarantees "To is
 * never before From" at the source, regardless of whether the value came
 * from the native date picker or was typed directly:
 *
 * - Raising From past the current To pushes To forward to match, instead of
 *   silently sending an inverted range to the API.
 * - Setting To to a date before the current From is clamped up to From.
 * - `min`/`max` are also set on the inputs themselves so the native date
 *   picker never *offers* an invalid combination in the first place — the
 *   handlers above are what make the guarantee hold even when a browser
 *   lets a value through the picker doesn't block (e.g. typed input).
 *
 * The backend's own filter schemas enforce the same "to >= from" rule
 * server-side (see `dateRangeGuard` in the backend's validation utils) —
 * this component is the UI half of that pair, not a replacement for it.
 */
export function DateRangeFilter({
  from,
  to,
  onFromChange,
  onToChange,
  fromLabel = "From",
  toLabel = "To",
  variant = "labeled",
  className = DEFAULT_INPUT_CLASS,
}: DateRangeFilterProps) {
  const handleFromChange = (value: string) => {
    onFromChange(value);
    if (value && to && to < value) {
      onToChange(value);
    }
  };

  const handleToChange = (value: string) => {
    if (value && from && value < from) {
      onToChange(from);
      return;
    }
    onToChange(value);
  };

  const fromInput = (
    <input
      type="date"
      value={from}
      max={to || undefined}
      onChange={(e) => handleFromChange(e.target.value)}
      className={className}
      title={variant === "compact" ? fromLabel : undefined}
    />
  );
  const toInput = (
    <input
      type="date"
      value={to}
      min={from || undefined}
      onChange={(e) => handleToChange(e.target.value)}
      className={className}
      title={variant === "compact" ? toLabel : undefined}
    />
  );

  if (variant === "compact") {
    return (
      <>
        {fromInput}
        {toInput}
      </>
    );
  }

  return (
    <>
      <label className="flex items-center gap-1.5 text-sm text-dark-500 dark:text-dark-400">
        {fromLabel}
        {fromInput}
      </label>
      <label className="flex items-center gap-1.5 text-sm text-dark-500 dark:text-dark-400">
        {toLabel}
        {toInput}
      </label>
    </>
  );
}
