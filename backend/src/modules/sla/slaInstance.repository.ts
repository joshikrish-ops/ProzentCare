import { DataSource, EntityManager } from "typeorm";
import { SlaInstance } from "../../entities/tenant/SlaInstance";

/**
 * `DataSource` outside a transaction, or the `EntityManager` handed to a
 * `ds.transaction(async (manager) => ...)` callback — same
 * tickets.repository.ts convention this mirrors, since an `SlaInstance` is
 * created inside `ticketsService.create()`'s own transaction (Sprint 21)
 * and will be read/written by Sprint 22's worker outside one.
 */
type DsOrManager = DataSource | EntityManager;

/**
 * Phase 2 PRD — tenant-store CRUD for `SlaInstance` (development plan §1.2).
 * Sprint 21 only ever creates cycle 1, at ticket-creation time; the
 * `findActiveForTicket`/`nextCycleNumber` helpers exist now so Sprint 22's
 * reopen-cycle handling (a brand-new `SlaInstance` per reopen, development
 * plan §3 "always new cycle, prior cycle immutable") has them ready rather
 * than reinventing this repository's shape later.
 */
export const slaInstanceRepository = {
  repo: (ds: DsOrManager) => ds.getRepository(SlaInstance),

  findActiveForTicket(ds: DsOrManager, ticketId: string) {
    return slaInstanceRepository.repo(ds).findOne({ where: { ticket: { id: ticketId }, isActive: true } });
  },

  /**
   * Sprint 23 (SLA UI) — the ticket detail screen wants to show SLA state
   * even after the current cycle has completed/breached and gone
   * `isActive: false` (e.g. viewing a resolved ticket's SLA panel), so this
   * reads the highest `cycleNumber` row regardless of `isActive`, unlike
   * `findActiveForTicket` above, which the lifecycle service/worker use
   * specifically because they only ever want to act on the live cycle.
   */
  findLatestForTicket(ds: DsOrManager, ticketId: string) {
    return slaInstanceRepository.repo(ds).findOne({ where: { ticket: { id: ticketId } }, order: { cycleNumber: "DESC" } });
  },

  async nextCycleNumber(ds: DsOrManager, ticketId: string): Promise<number> {
    const count = await slaInstanceRepository.repo(ds).count({ where: { ticket: { id: ticketId } } });
    return count + 1;
  },

  save(ds: DsOrManager, instance: SlaInstance) {
    return slaInstanceRepository.repo(ds).save(instance);
  },
};
