import { DataSource, LessThanOrEqual } from "typeorm";
import { logger } from "../../config/logger";
import { Customer } from "../../entities/master/Customer";
import { DueWork } from "../../entities/tenant/DueWork";

export type DueWorkHandler = (ds: DataSource, customer: Customer, work: DueWork) => Promise<void>;

const handlers = new Map<string, DueWorkHandler>();
export function registerDueWork(kind: string, handler: DueWorkHandler): void {
  handlers.set(kind, handler);
}

export async function scheduleDueWork(ds: DataSource, kind: string, subjectId: string, dueAt: Date, payload: Record<string, unknown> = {}): Promise<void> {
  const repo = ds.getRepository(DueWork);
  await repo.save(repo.create({ kind, subjectId, dueAt, status: "PENDING", payload: JSON.stringify(payload), attempts: 0 }));
}

export async function cancelDueWork(ds: DataSource, kind: string, subjectId: string): Promise<void> {
  await ds.getRepository(DueWork).update({ kind, subjectId, status: "PENDING" }, { status: "CANCELLED" });
}

/** Persisted timers (PRD §22.14): run what is due; failures retry up to five times. */
export async function runDueWork(ds: DataSource, customer: Customer, now: Date = new Date()): Promise<number> {
  const repo = ds.getRepository(DueWork);
  const due = await repo.find({ where: { status: "PENDING", dueAt: LessThanOrEqual(now) }, order: { dueAt: "ASC" }, take: 200 });
  for (const work of due) {
    // An earlier item in this batch may have cancelled this one.
    if ((await repo.findOneBy({ id: work.id }))?.status !== "PENDING") continue;
    try {
      await handlers.get(work.kind)?.(ds, customer, work);
      await repo.update({ id: work.id, status: "PENDING" }, { status: "DONE" });
    } catch (err) {
      const attempts = work.attempts + 1;
      await repo.update(work.id, { attempts, status: attempts >= 5 ? "FAILED" : "PENDING", lastError: (err instanceof Error ? err.message : String(err)).slice(0, 500) });
      logger.error("Scheduled work failed", { workId: work.id, kind: work.kind, attempts, error: err instanceof Error ? err.message : err });
    }
  }
  return due.length;
}
