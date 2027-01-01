import { useCallback, useEffect, useState } from "react";
import { Button } from "../ui/Button";
import { useToast } from "../ui/Toast";
import { getApiErrorMessage } from "../../services/api";
import { portalApi } from "../../services/portalApi";
import type { Json } from "../../services/phase3.service";
import type { TicketDto } from "../../types/ticket";
import { inputClass } from "./ui";

const card = "rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900";
const title = "text-sm font-semibold text-dark-900 dark:text-dark-50";

/** What a customer sees from workflow features: their own approvals, linked tickets and shared fields. */
export function PortalPhase3Panels({ ticket, onChanged }: { ticket: TicketDto; onChanged: () => void }) {
  const toast = useToast();
  const [approvals, setApprovals] = useState<Json[]>([]);
  const [links, setLinks] = useState<Json[]>([]);
  const [comments, setComments] = useState<Json>({});

  const load = useCallback(() => {
    portalApi.get(`/tickets/${ticket.id}/approvals`).then((r) => setApprovals(r.data.data)).catch(() => setApprovals([]));
    portalApi.get(`/tickets/${ticket.id}/links`).then((r) => setLinks(r.data.data.items)).catch(() => setLinks([]));
  }, [ticket.id]);
  useEffect(load, [load, ticket.statusId]);

  const decide = async (id: string, path: string, done: string) => {
    try {
      await portalApi.post(`/tickets/${ticket.id}/approvals/${id}/${path}`, { comment: comments[id] || undefined });
      toast.show("success", done);
      load();
      onChanged();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Could not record your decision"));
    }
  };

  return (
    <>
      {approvals.length > 0 && (
        <section className={card}>
          <h2 className={title}>Your approvals</h2>
          <ul className="mt-3 flex flex-col gap-3 text-sm text-dark-700 dark:text-dark-200">
            {approvals.map((a) => (
              <li key={a.id} className="flex flex-col gap-2">
                <span>
                  <span className="font-medium">{a.name}</span>: {a.awaitingMe ? "waiting for you" : a.status.toLowerCase().replace(/_/g, " ")}
                </span>
                {a.awaitingMe && (
                  <>
                    <textarea aria-label="Comment" placeholder="Comment" rows={2} className={inputClass} value={comments[a.id] ?? ""} onChange={(e) => setComments({ ...comments, [a.id]: e.target.value })} />
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => void decide(a.id, "approve", "Approved")}>
                        Approve
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => void decide(a.id, "reject", "Rejected")}>
                        Reject
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => void decide(a.id, "request-changes", "Asked for changes")}>
                        Request changes
                      </Button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {links.length > 0 && (
        <section className={card}>
          <h2 className={title}>Linked tickets</h2>
          <ul className="mt-2 flex flex-col gap-1 text-sm text-dark-700 dark:text-dark-200">
            {links.map((l) => (
              <li key={l.id}>
                {l.relation}: {l.ticketNumber} — {l.summary} ({l.statusName})
              </li>
            ))}
          </ul>
        </section>
      )}
      {ticket.customFields.length > 0 && (
        <section className={card}>
          <h2 className={title}>Additional information</h2>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm text-dark-900 dark:text-dark-50">
            {ticket.customFields.map((f) => (
              <div key={f.code}>
                <dt className="text-dark-500">{f.label}</dt>
                <dd>{Array.isArray(f.value) ? f.value.join(", ") : f.value === true ? "Yes" : f.value === false ? "No" : String(f.value ?? "—")}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </>
  );
}
