import type { FieldValues, Path, UseFormRegister } from "react-hook-form";
import { CONTEXT_FIELDS } from "./contextFields";
import type { TicketDto } from "../../types/ticket";

const inputClass =
  "rounded-md border border-dark-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50";

export function ContextFieldInputs<T extends FieldValues>({ register }: { register: UseFormRegister<T> }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {CONTEXT_FIELDS.map((f) => (
        <label key={f.key} className="flex flex-col gap-1 text-sm font-medium text-dark-700 dark:text-dark-200">
          {f.label}
          {f.type === "textarea" ? (
            <textarea rows={2} className={inputClass} {...register(f.key as Path<T>)} />
          ) : (
            <input type={f.type} className={inputClass} {...register(f.key as Path<T>)} />
          )}
        </label>
      ))}
    </div>
  );
}

function Section({ title, rows }: { title: string; rows: [string, string | null][] }) {
  const filled = rows.filter(([, value]) => value);
  if (filled.length === 0) return null;
  return (
    <section className="rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
      <h2 className="mb-3 text-sm font-semibold text-dark-900 dark:text-dark-50">{title}</h2>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {filled.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs font-medium uppercase tracking-wide text-dark-400 dark:text-dark-500">{label}</dt>
            <dd className="mt-0.5 whitespace-pre-wrap break-words text-sm text-dark-900 dark:text-dark-50">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function ContextSection({ ticket }: { ticket: TicketDto }) {
  return <Section title="Technical & Business Context" rows={CONTEXT_FIELDS.map((f) => [f.label, ticket[f.key]])} />;
}

const VERIFICATION_LABELS: Record<string, string> = { PENDING: "Awaiting customer", CONFIRMED: "Confirmed by customer", REJECTED: "Rejected by customer" };
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : null);

/** PRD §64.4/§69 — root cause and corrective action arrive empty for a customer, so they simply do not show. */
export function ResolutionSection({ ticket }: { ticket: TicketDto }) {
  return (
    <Section
      title="Resolution"
      rows={[
        ["Resolution summary", ticket.resolutionSummary],
        ["Root cause", ticket.rootCause],
        ["Corrective action", ticket.correctiveAction],
        ["Workaround", ticket.workaround],
        ["Resolution version", ticket.resolutionVersion],
        ["Resolved by", ticket.resolvedByName],
        ["Resolved", when(ticket.resolvedAt)],
        ["Customer verification", ticket.customerVerification ? VERIFICATION_LABELS[ticket.customerVerification] : null],
        ["Closed by", ticket.closedByName],
        ["Closed", when(ticket.closedAt)],
        ["Closure reason", ticket.closureReason],
        ["Last reopen reason", ticket.reopenReason],
        ["Reopened", when(ticket.reopenedAt)],
      ]}
    />
  );
}
