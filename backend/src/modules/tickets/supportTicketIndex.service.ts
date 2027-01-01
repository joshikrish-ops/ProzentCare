import { AppDataSource } from "../../database/data-source";
import { SupportTicketIndex } from "../../entities/master/SupportTicketIndex";
import { SlaState } from "../../entities/master/SlaInstanceIndex";
import { logger } from "../../config/logger";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const MAX_ATTEMPTS = 3;

/**
 * Round-2 gap-fix (Tier 4 #10) — how long a `descriptionExcerpt` is allowed
 * to be. Long enough to comfortably contain a keyword match; short enough
 * that this stays "an excerpt for search," not a second copy of the whole
 * tenant-store field (see `SupportTicketIndex.ts`'s doc comment on why this
 * table stays a thin projection at all).
 */
const DESCRIPTION_EXCERPT_LENGTH = 500;

export function excerptDescription(description: string): string {
  return description.length > DESCRIPTION_EXCERPT_LENGTH ? description.slice(0, DESCRIPTION_EXCERPT_LENGTH) : description;
}

/**
 * Keeps the master-store `support_ticket_index` (development plan §1.1) in
 * sync with a tenant store's own `tickets` row. Called as "an explicit,
 * retryable step from the very first ticket-creation endpoint" (development
 * plan's Sprint 5 note) — deliberately best-effort, not transactional with
 * the tenant-store write it follows: the two are different database
 * connections (a different physical database on MySQL), so there is no
 * distributed transaction to wrap them in (§1.9, the same reasoning already
 * applied to tenant provisioning in Sprint 3).
 *
 * If every retry fails, this logs loudly and returns rather than throwing —
 * a ticket that exists in its tenant store but is momentarily missing from
 * the cross-customer index is a visible, reconcilable gap (Sprint 6+ is
 * where reconciliation tooling belongs, per the development plan's Sprint 3
 * precedent for the same kind of two-store consistency problem); a ticket
 * that was never created because its OWN store's write is fine but this
 * side-channel index failed would be a much worse failure mode.
 */
type UpsertData = {
  supportLevelId?: string | null;
  slaPolicyId?: string | null;
  ticketId: string;
  ticketNumber: string;
  customerId: string;
  customerName: string;
  applicationId: string;
  applicationName: string;
  moduleId: string | null;
  moduleName: string | null;
  categoryId?: string | null;
  ticketTypeId: string;
  ticketTypeName: string;
  priorityId: string;
  priorityCode: string;
  severityId: string;
  severityCode: string;
  statusId: string;
  statusCode: string;
  assigneeId?: string | null;
  assigneeName?: string | null;
  summary: string;
  /** Round-2 gap-fix (Tier 4 #10) — see `excerptDescription()` above; always populated at `upsert()` time (a ticket's description is mandatory), optional only on `patch()` via `Partial<Omit<UpsertData, "ticketId">>`. */
  descriptionExcerpt?: string | null;
  /**
   * Sprint 23 (SLA UI) — synced in from `SlaInstanceIndex` by
   * `slaInstanceIndexService.upsert()`/`.patch()`, never set directly by
   * ticket-mutation call sites (which don't have SLA state to give).
   * Optional/nullable throughout: a ticket with no SLA policy has none of
   * these.
   */
  slaResponseState?: SlaState | null;
  slaResolutionState?: SlaState | null;
  slaResponseDueAt?: Date | null;
  slaResolutionDueAt?: Date | null;
  /**
   * Sprint 26 (Dashboards) — synced in from `Ticket.escalationLevel` by
   * `tickets.service.ts`'s `escalateTicket()` only, never set at
   * ticket-creation time (a brand-new ticket has never been escalated).
   */
  escalationLevel?: number;
  lastEscalatedAt?: Date | null;
};

export const supportTicketIndexService = {
  async upsert(data: UpsertData): Promise<void> {
    const repo = AppDataSource.getRepository(SupportTicketIndex);

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        const existing = await repo.findOneBy({ ticketId: data.ticketId });
        const entity = existing ?? repo.create({ ticketId: data.ticketId });
        Object.assign(entity, data);
        await repo.save(entity);
        return;
      } catch (err) {
        if (attempt === MAX_ATTEMPTS) {
          logger.error(
            "Support ticket index sync failed after retries — the ticket exists in its tenant store but will not appear in cross-customer queues/dashboards until reconciled",
            { ticketId: data.ticketId, ticketNumber: data.ticketNumber, error: err instanceof Error ? err.message : err },
          );
          return;
        }
        await sleep(50 * attempt);
      }
    }
  },

  /**
   * Sprint 6: a partial, in-place update for the fields a single processing
   * action changes (status/priority/severity/assignment) — cheaper and less
   * error-prone than making every call site reconstruct the full `upsert()`
   * payload (customer name, application name, ...) just to change one
   * field. Same best-effort retry discipline as `upsert()` — see that
   * method's doc comment for why this never throws. If the row is missing
   * entirely (the original `create()`-time upsert never landed), this logs
   * and returns rather than creating a partial row with the rest of its
   * fields blank — a follow-up reconciliation pass (not built until
   * Sprint 6+ tooling exists) is the right fix for that gap, not a
   * best-effort patch silently inventing placeholder values.
   */
  async patch(ticketId: string, changes: Partial<Omit<UpsertData, "ticketId">>): Promise<void> {
    const repo = AppDataSource.getRepository(SupportTicketIndex);

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        const existing = await repo.findOneBy({ ticketId });
        if (!existing) {
          logger.error(
            "Support ticket index patch skipped — no existing row for this ticket (its create-time sync may have failed and never been reconciled)",
            { ticketId, changes },
          );
          return;
        }
        Object.assign(existing, changes);
        await repo.save(existing);
        return;
      } catch (err) {
        if (attempt === MAX_ATTEMPTS) {
          logger.error("Support ticket index patch failed after retries", {
            ticketId,
            changes,
            error: err instanceof Error ? err.message : err,
          });
          return;
        }
        await sleep(50 * attempt);
      }
    }
  },
};
