import { AppDataSource } from "../../database/data-source";
import { SlaInstanceIndex, SlaState } from "../../entities/master/SlaInstanceIndex";
import { supportTicketIndexService } from "../tickets/supportTicketIndex.service";
import { logger } from "../../config/logger";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const MAX_ATTEMPTS = 3;

type UpsertData = {
  slaInstanceId: string;
  ticketId: string;
  ticketNumber: string;
  customerId: string;
  customerName: string;
  slaPolicyId: string;
  slaPolicyVersionId: string;
  priorityId: string;
  priorityCode: string;
  responseState: SlaState;
  resolutionState: SlaState;
  responseDueAt: Date | null;
  resolutionDueAt: Date | null;
  isActive: boolean;
  respondedAt?: Date | null;
  resolvedAt?: Date | null;
  responseTargetMinutes?: number | null;
  resolutionTargetMinutes?: number | null;
  pausedMinutes?: number | null;
};

/**
 * Keeps the master-store `sla_instance_index` (development plan §1.2) in
 * sync with a tenant store's own `sla_instances` row — the SLA-worker
 * equivalent of `supportTicketIndex.service.ts`, same best-effort,
 * retryable, "never the source of truth, never fails the caller" contract
 * as that file (see its own doc comment for the full reasoning: two
 * different database connections, no distributed transaction available).
 *
 * `SlaInstanceIndex.ts`'s own doc comment names this file as the intended
 * caller for Sprint 21's initialization hook (this `upsert()`), with
 * Sprint 22's worker calling it again on every subsequent state change —
 * so this module, not a new one, is where that later write path belongs
 * too.
 *
 * Sprint 23 (SLA UI) — every successful save here also best-effort-mirrors
 * the 4 SLA fields onto that ticket's `SupportTicketIndex` row (via
 * `syncSupportTicketIndex()` below), so the vendor Ticket Queue can show an
 * SLA column/filter without its own per-row tenant lookup. This is done
 * centrally, here, rather than at every `tickets.service.ts` /
 * `slaLifecycle.service.ts` / `sla-worker.ts` call site, because `patch()`
 * already has the full merged current state in hand regardless of which
 * specific fields that particular caller changed — reopen()'s two calls in
 * `slaLifecycle.service.ts` (closing the previous cycle, then upserting the
 * new one) run sequentially in the same `await` chain, so the net effect on
 * `SupportTicketIndex` is always the most recent call's state, same as here.
 */
async function syncSupportTicketIndex(entity: SlaInstanceIndex): Promise<void> {
  await supportTicketIndexService.patch(entity.ticketId, {
    slaResponseState: entity.responseState,
    slaResolutionState: entity.resolutionState,
    slaResponseDueAt: entity.responseDueAt ?? null,
    slaResolutionDueAt: entity.resolutionDueAt ?? null,
  });
}

export const slaInstanceIndexService = {
  async upsert(data: UpsertData): Promise<void> {
    const repo = AppDataSource.getRepository(SlaInstanceIndex);

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        const existing = await repo.findOneBy({ slaInstanceId: data.slaInstanceId });
        const entity = existing ?? repo.create({ slaInstanceId: data.slaInstanceId });
        Object.assign(entity, data);
        await repo.save(entity);
        await syncSupportTicketIndex(entity);
        return;
      } catch (err) {
        if (attempt === MAX_ATTEMPTS) {
          logger.error(
            "SLA instance index sync failed after retries — the SLA instance exists in its tenant store but will not appear in the cross-customer SLA worker's index until reconciled",
            { slaInstanceId: data.slaInstanceId, ticketId: data.ticketId, error: err instanceof Error ? err.message : err },
          );
          return;
        }
        await sleep(50 * attempt);
      }
    }
  },

  /**
   * Sprint 22 — the `SlaInstanceIndex` equivalent of
   * `supportTicketIndexService.patch()`: a partial, in-place update for the
   * fields the SLA lifecycle service and worker change one at a time
   * (state transitions, due-date extensions from a pause, `isActive`
   * flipping false on completion/cancellation) without every call site
   * having to reconstruct the full `upsert()` payload. Same best-effort
   * retry discipline — see `upsert()`'s doc comment for why this never
   * throws. If the row is missing entirely, this logs and returns rather
   * than creating a partial row (same reasoning as
   * `supportTicketIndexService.patch()`).
   */
  async patch(slaInstanceId: string, changes: Partial<Omit<UpsertData, "slaInstanceId">>): Promise<void> {
    const repo = AppDataSource.getRepository(SlaInstanceIndex);

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        const existing = await repo.findOneBy({ slaInstanceId });
        if (!existing) {
          logger.error(
            "SLA instance index patch skipped — no existing row for this instance (its create-time sync may have failed and never been reconciled)",
            { slaInstanceId, changes },
          );
          return;
        }
        Object.assign(existing, changes);
        await repo.save(existing);
        await syncSupportTicketIndex(existing);
        return;
      } catch (err) {
        if (attempt === MAX_ATTEMPTS) {
          logger.error("SLA instance index patch failed after retries", {
            slaInstanceId,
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
