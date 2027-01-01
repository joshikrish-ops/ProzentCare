import { z } from "zod";

/**
 * Dev-standard cross-field guard for every "From/To" date-range filter in
 * this codebase (Ticket Queue, Reports, Audit Log, Dashboards, and any
 * future one) — rejects a range where the To date precedes the From date
 * instead of silently returning an empty (or worse, subtly wrong) result
 * set. This is the server-side half of the pair; `DateRangeFilter.tsx` on
 * the frontend is the UI half (it also stops the user from picking an
 * inverted range in the first place) — this guard is what still holds if a
 * request bypasses the UI entirely (a direct API call, a future screen that
 * forgets to reuse the component).
 *
 * Chain onto the end of a filter schema that already declares the two
 * coerced-date fields:
 *
 *   z.object({
 *     ...,
 *     createdFrom: z.coerce.date().optional(),
 *     createdTo: z.coerce.date().optional(),
 *   }).superRefine(dateRangeGuard("createdFrom", "createdTo"))
 *
 * Call it once per From/To pair a schema defines (e.g. a schema with both a
 * Created range and an Updated range chains this twice).
 */
export function dateRangeGuard<TFrom extends string, TTo extends string>(fromKey: TFrom, toKey: TTo) {
  return (data: Partial<Record<TFrom | TTo, Date | undefined>>, ctx: z.RefinementCtx) => {
    const from = data[fromKey];
    const to = data[toKey];
    if (from && to && to < from) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${String(toKey)} must be on or after ${String(fromKey)}`,
        path: [toKey],
      });
    }
  };
}
