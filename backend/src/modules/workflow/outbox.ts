import { AsyncLocalStorage } from "async_hooks";
import { DataSource, EntityManager, In, IsNull, LessThanOrEqual } from "typeorm";
import { v4 as uuidv4 } from "uuid";
import { logger } from "../../config/logger";
import { Customer } from "../../entities/master/Customer";
import { OutboxEvent } from "../../entities/tenant/OutboxEvent";

export interface DomainEvent {
  id: string;
  type: string;
  customerId: string;
  aggregateId: string;
  occurredAt: Date;
  correlationId: string | null;
  data: Record<string, unknown>;
  ruleChain: string[];
}

export type Consumer = (ds: DataSource, customer: Customer, event: DomainEvent) => Promise<void>;

const consumers: Consumer[] = [];
export const ruleChain = new AsyncLocalStorage<string[]>();
export function registerConsumer(consumer: Consumer): void {
  consumers.push(consumer);
}

const MAX_ATTEMPTS = 5;

/** Written in the same transaction as the change that caused it (§22.12). */
export async function publish(db: DataSource | EntityManager, customerId: string, type: string, aggregateId: string, data: Record<string, unknown> = {}, correlationId?: string): Promise<void> {
  const repo = db.getRepository(OutboxEvent);
  await repo.save(
    repo.create({
      eventType: type,
      aggregateId,
      schemaVersion: 1,
      // Events raised while a business rule acts remember which rules led to them (loop prevention).
      payload: JSON.stringify({ customerId, data, ruleChain: ruleChain.getStore() ?? [] }),
      correlationId: correlationId ?? uuidv4(),
      status: "PENDING",
      attempts: 0,
      nextAttemptAt: null,
    }),
  );
}

let running: Promise<void> = Promise.resolve();
const delivering = new AsyncLocalStorage<boolean>();

/**
 * At-least-once delivery with bounded retry and backoff. Consumers must be
 * idempotent. Runs are chained so one process never delivers the same event
 * twice at once; a consumer that changes a ticket does not wait on itself —
 * the events it publishes are picked up by the run already in progress.
 */
export function dispatchOutbox(ds: DataSource, customer: Customer): Promise<void> {
  if (delivering.getStore()) return Promise.resolve();
  running = running
    .then(() => delivering.run(true, () => deliver(ds, customer)))
    .catch((err) => {
      logger.error("Outbox dispatch failed", { error: err instanceof Error ? err.message : err });
    });
  return running;
}

async function deliver(ds: DataSource, customer: Customer): Promise<void> {
  const repo = ds.getRepository(OutboxEvent);
  // A consumer can publish further events; a few passes drain them without ever looping for ever.
  for (let pass = 0; pass < 5; pass++) {
    const due = await repo.find({
      where: [
        { status: "PENDING", nextAttemptAt: IsNull() },
        { status: "PENDING", nextAttemptAt: LessThanOrEqual(new Date()) },
      ],
      order: { occurredAt: "ASC" },
      take: 100,
    });
    if (!due.length) return;
    for (const row of due) {
      const body = JSON.parse(row.payload ?? "{}") as { customerId: string; data: Record<string, unknown>; ruleChain?: string[] };
      const event: DomainEvent = {
        id: row.id,
        type: row.eventType,
        customerId: body.customerId,
        aggregateId: row.aggregateId,
        occurredAt: row.occurredAt,
        correlationId: row.correlationId ?? null,
        data: body.data,
        ruleChain: body.ruleChain ?? [],
      };
      try {
        for (const consumer of consumers) await consumer(ds, customer, event);
        row.status = "DELIVERED";
        row.deliveredAt = new Date();
        row.lastError = null;
      } catch (err) {
        row.attempts += 1;
        row.lastError = (err instanceof Error ? err.message : String(err)).slice(0, 500);
        row.status = row.attempts >= MAX_ATTEMPTS ? "FAILED" : "PENDING";
        row.nextAttemptAt = new Date(Date.now() + 2 ** row.attempts * 30_000);
        logger.error("Outbox event delivery failed", { eventId: row.id, type: row.eventType, attempts: row.attempts, error: row.lastError });
      }
      await repo.save(row);
    }
  }
}

export async function retryFailed(ds: DataSource, ids: string[]): Promise<void> {
  if (ids.length) await ds.getRepository(OutboxEvent).update({ id: In(ids) }, { status: "PENDING", attempts: 0, nextAttemptAt: null });
}
