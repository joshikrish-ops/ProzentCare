import { AppDataSource } from "../../database/data-source";
import { TicketNumberCounter } from "../../entities/master/TicketNumberCounter";
import { AppError } from "../../utils/AppError";

/**
 * PRD §15: "every ticket receives a unique system-generated ticket number
 * ... unique, sequential, searchable, never reused ... the numbering
 * mechanism should be isolated so the format can be changed later." This
 * whole module IS that isolation boundary — every other module asks for
 * `ticketNumberService.next()` and never touches `TicketNumberCounter` or
 * the format constants below itself. Changing the format later (a
 * different prefix, per-application series, resetting padding) is a change
 * to this one file.
 *
 * Development plan §1.9: no engine-specific `SEQUENCE`/`AUTO_INCREMENT`
 * trick, because the counter must be portable across Postgres/MySQL/MSSQL
 * and (development plan §1.1) globally unique across every tenant store —
 * a per-tenant sequence would let two different customers' tickets
 * collide on the same number. Instead: an application-level atomic
 * increment — `SELECT ... FOR UPDATE` (TypeORM's `pessimistic_write` lock,
 * which every one of the three drivers translates to its own row-locking
 * read) inside a transaction, with a short retry loop for the rare
 * transient conflict (a lock-wait timeout, or the lazy-create race
 * described below) rather than surfacing it to the caller.
 */
const TICKET_NUMBER_PREFIX = "PC-";
const TICKET_NUMBER_PAD = 6;
const COUNTER_KEY = "default";
const MAX_ATTEMPTS = 5;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function format(value: number): string {
  return `${TICKET_NUMBER_PREFIX}${String(value).padStart(TICKET_NUMBER_PAD, "0")}`;
}

export const ticketNumberService = {
  /**
   * `npm run seed` creates the `"default"` counter row ahead of time
   * (seeds/seedConfigData.ts) so this almost never has to lazily create it
   * — but if it's missing anyway (a fresh DB nobody seeded yet), this
   * still self-heals: two concurrent callers racing to insert the same
   * `key: "default"` row will have one succeed and one hit the table's
   * unique constraint, which is caught below and retried — on the retry,
   * the row now exists and gets locked normally.
   */
  async next(): Promise<string> {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        return await AppDataSource.transaction(async (manager) => {
          const repo = manager.getRepository(TicketNumberCounter);
          let counter = await repo
            .createQueryBuilder("counter")
            .setLock("pessimistic_write")
            .where("counter.key = :key", { key: COUNTER_KEY })
            .getOne();

          if (!counter) {
            counter = repo.create({ key: COUNTER_KEY, lastValue: 0 });
          }
          counter.lastValue += 1;
          await repo.save(counter);
          return format(counter.lastValue);
        });
      } catch (err) {
        if (attempt === MAX_ATTEMPTS) {
          throw AppError.internal("Failed to generate a ticket number after several attempts, please try again");
        }
        await sleep(25 * attempt);
      }
    }
    // Unreachable — satisfies TypeScript's control-flow analysis.
    throw AppError.internal("Failed to generate a ticket number");
  },
};
