import { DataSource, MoreThan } from "typeorm";
import { env } from "../../../config/env";
import { logger } from "../../../config/logger";
import { AppDataSource } from "../../../database/data-source";
import { tenantConnectionManager } from "../../../database/tenant-connection-manager";
import { customersRepository } from "../../customers/customers.repository";
import { Customer } from "../../../entities/master/Customer";
import { SlaInstanceIndex } from "../../../entities/master/SlaInstanceIndex";
import { SlaPolicyRule } from "../../../entities/master/SlaPolicyRule";
import { SlaInstance } from "../../../entities/tenant/SlaInstance";
import { SlaEvent, SlaEventType } from "../../../entities/tenant/SlaEvent";
import { Ticket } from "../../../entities/tenant/Ticket";
import { slaInstanceIndexService } from "../slaInstanceIndexService";
import { slaNotifier } from "../slaNotifier";
import { AUDIT_ACTIONS } from "../../audit/auditLog.types";
import { auditSla } from "../slaAudit";
import { escalationEvaluator } from "../../escalation-rules/escalationEvaluator";

/**
 * A single tenant-store write helper shared by both dimensions below —
 * writes an `SlaEvent` row only if one doesn't already exist for this
 * `(instance, eventType, threshold)` triple (the primary idempotency guard
 * for warnings, which can otherwise fire once per tick forever), and
 * additionally swallows a duplicate-key error from `save()` as
 * defense-in-depth against two overlapping ticks (development plan §1.3:
 * this worker is meant to run as one designated `setInterval` process, so
 * that race should be rare, not routine).
 *
 * Sprint 25 (Automatic Escalation) — now returns whether this call actually
 * wrote a new row (`true`) or found a duplicate/lost the race (`false`),
 * since that's exactly the "is this a fresh signal, or a routine re-check"
 * distinction `escalationEvaluator.ts`'s `evaluateEventTrigger` needs: a
 * `SLA_WARNING`/`SLA_BREACH` rule must fire once per threshold crossing, not
 * once per tick for as long as the ticket stays in that state.
 */
async function writeEventOnce(ds: DataSource, instance: SlaInstance, eventType: SlaEventType, threshold: number, occurredAt: Date): Promise<boolean> {
  const repo = ds.getRepository(SlaEvent);
  const existing = await repo.findOne({ where: { slaInstance: { id: instance.id }, eventType, threshold } });
  if (existing) return false;
  try {
    await repo.save(repo.create({ slaInstance: instance, eventType, threshold, occurredAt }));
    return true;
  } catch (err) {
    logger.debug("SLA worker: event already recorded (race-safe skip)", {
      slaInstanceId: instance.id,
      eventType,
      threshold,
      error: err instanceof Error ? err.message : err,
    });
    return false;
  }
}

interface DimensionConfig {
  label: "response" | "resolution";
  stateField: "responseState" | "resolutionState";
  dueAtField: "responseDueAt" | "resolutionDueAt";
  timeMinutesField: "responseTimeMinutes" | "resolutionTimeMinutes";
  warningEventType: SlaEventType;
  breachEventType: SlaEventType;
}

const RESPONSE_DIMENSION: DimensionConfig = {
  label: "response",
  stateField: "responseState",
  dueAtField: "responseDueAt",
  timeMinutesField: "responseTimeMinutes",
  warningEventType: "RESPONSE_WARNING",
  breachEventType: "RESPONSE_BREACH",
};

const RESOLUTION_DIMENSION: DimensionConfig = {
  label: "resolution",
  stateField: "resolutionState",
  dueAtField: "resolutionDueAt",
  timeMinutesField: "resolutionTimeMinutes",
  warningEventType: "RESOLUTION_WARNING",
  breachEventType: "RESOLUTION_BREACH",
};

interface WarningLevels {
  warningPercent: number | null;
  criticalPercent: number | null;
  warningRemainingMinutes: number | null;
}

function makeWarningLookup() {
  const cache = new Map<string, Promise<WarningLevels>>();
  return (slaPolicyVersionId: string, priorityId: string): Promise<WarningLevels> => {
    const key = `${slaPolicyVersionId}:${priorityId}`;
    let entry = cache.get(key);
    if (!entry) {
      entry = AppDataSource.getRepository(SlaPolicyRule)
        .findOne({ where: { slaPolicyVersion: { id: slaPolicyVersionId }, priority: { id: priorityId } } })
        .then((rule) => ({
          warningPercent: rule?.warningThresholdPercent ?? null,
          criticalPercent: rule?.criticalThresholdPercent ?? null,
          warningRemainingMinutes: rule?.warningRemainingMinutes ?? null,
        }));
      cache.set(key, entry);
    }
    return entry;
  };
}

type WarningLookup = ReturnType<typeof makeWarningLookup>;

/** One dimension's outcome for this tick — `stateChanged` drives the existing sync-the-row logic; `firedWarning`/`firedBreach` are Sprint 25's added signal for `escalationEvaluator.ts` (a brand-new event this tick, never a routine re-check of already-recorded state). */
type Notice = "warning" | "critical" | "breach";

interface DimensionEvalResult {
  stateChanged: boolean;
  /** The most serious level newly reached on this tick, if any. */
  notice: Notice | null;
}

const DIMENSION_UNCHANGED: DimensionEvalResult = { stateChanged: false, notice: null };

async function evaluateDimension(
  ds: DataSource,
  instance: SlaInstance,
  dim: DimensionConfig,
  now: Date,
  levelsFor: WarningLookup,
): Promise<DimensionEvalResult> {
  if (instance[dim.stateField] !== "RUNNING") return DIMENSION_UNCHANGED;

  const dueAt = instance[dim.dueAtField];
  if (!dueAt) return DIMENSION_UNCHANGED;

  if (now.getTime() >= dueAt.getTime()) {
    const fired = await writeEventOnce(ds, instance, dim.breachEventType, 0, now);
    instance[dim.stateField] = "BREACHED";
    instance[dim.label === "response" ? "responseBreachedAt" : "resolutionBreachedAt"] = dueAt;
    return { stateChanged: true, notice: fired ? "breach" : null };
  }

  const levels = await levelsFor(instance.slaPolicyVersionId, instance.priorityIdAtCreation);
  const timeMinutes = instance[dim.timeMinutesField];
  const reached = (percent: number) => now.getTime() >= dueAt.getTime() - timeMinutes * (1 - percent / 100) * 60000;

  let notice: Notice | null = null;
  // `threshold` is what makes each level fire once: the percentage, or the negated minutes for a remaining-time warning.
  if (levels.warningPercent != null && reached(levels.warningPercent)) {
    if (await writeEventOnce(ds, instance, dim.warningEventType, levels.warningPercent, now)) notice = "warning";
  }
  if (levels.warningRemainingMinutes != null && now.getTime() >= dueAt.getTime() - levels.warningRemainingMinutes * 60000) {
    if (await writeEventOnce(ds, instance, dim.warningEventType, -levels.warningRemainingMinutes, now)) notice = "warning";
  }
  if (levels.criticalPercent != null && reached(levels.criticalPercent)) {
    if (await writeEventOnce(ds, instance, dim.warningEventType, levels.criticalPercent, now)) notice = "critical";
  }

  return notice ? { stateChanged: false, notice } : DIMENSION_UNCHANGED;
}

async function evaluateInstance(
  tenantDs: DataSource,
  customer: Customer,
  indexRow: SlaInstanceIndex,
  levelsFor: WarningLookup,
): Promise<void> {
  const instanceRepo = tenantDs.getRepository(SlaInstance);
  const instance = await instanceRepo.findOne({ where: { id: indexRow.slaInstanceId } });
  if (!instance || !instance.isActive) return;

  const now = new Date();
  const results = [
    { dim: RESPONSE_DIMENSION, ...(await evaluateDimension(tenantDs, instance, RESPONSE_DIMENSION, now, levelsFor)) },
    { dim: RESOLUTION_DIMENSION, ...(await evaluateDimension(tenantDs, instance, RESOLUTION_DIMENSION, now, levelsFor)) },
  ];

  if (results.some((r) => r.stateChanged)) {
    await instanceRepo.save(instance);
    await tenantDs
      .getRepository(Ticket)
      .update({ id: indexRow.ticketId }, { slaResponseState: instance.responseState, slaResolutionState: instance.resolutionState });

    await slaInstanceIndexService.patch(instance.id, {
      responseState: instance.responseState,
      resolutionState: instance.resolutionState,
    });

    logger.info("SLA worker: instance state changed", {
      slaInstanceId: instance.id,
      ticketId: indexRow.ticketId,
      responseState: instance.responseState,
      resolutionState: instance.resolutionState,
    });
  }

  const anyNewWarning = results.some((r) => r.notice === "warning" || r.notice === "critical");
  const anyNewBreach = results.some((r) => r.notice === "breach");
  const anyCurrentlyBreached = instance.responseState === "BREACHED" || instance.resolutionState === "BREACHED";

  if (!anyNewWarning && !anyNewBreach && !anyCurrentlyBreached) return;

  const ticket = await tenantDs.getRepository(Ticket).findOne({ where: { id: indexRow.ticketId } });
  if (!ticket) return;

  for (const result of results) {
    if (!result.notice) continue;
    await slaNotifier.notify(customer, ticket, result.notice, { slaType: result.dim.label, dueAt: instance[result.dim.dueAtField] });
    await auditSla(result.notice === "breach" ? AUDIT_ACTIONS.SLA_BREACHED : AUDIT_ACTIONS.SLA_WARNING, ticket.id, {
      ticketNumber: ticket.ticketNumber,
      customer: customer.name,
      slaType: result.dim.label,
    });
  }

  if (anyNewWarning) await escalationEvaluator.evaluateEventTrigger(tenantDs, customer, ticket, "SLA_WARNING");
  if (anyNewBreach) await escalationEvaluator.evaluateEventTrigger(tenantDs, customer, ticket, "SLA_BREACH");
  if (instance.responseState === "BREACHED") await escalationEvaluator.evaluateBreachDuration(tenantDs, customer, ticket, instance, "response", now);
  if (instance.resolutionState === "BREACHED") await escalationEvaluator.evaluateBreachDuration(tenantDs, customer, ticket, instance, "resolution", now);
}

export const SLA_WORKER_BATCH_SIZE = 500;

async function evaluateBatch(dueRows: SlaInstanceIndex[]): Promise<void> {
  const byCustomer = new Map<string, SlaInstanceIndex[]>();
  for (const row of dueRows) {
    const list = byCustomer.get(row.customerId);
    if (list) list.push(row);
    else byCustomer.set(row.customerId, [row]);
  }

  for (const [customerId, rows] of byCustomer) {
    try {
      const customer = await customersRepository.findById(customerId);
      if (!customer || customer.provisioningStatus !== "provisioned") {
        logger.warn("SLA worker: skipping instances for a customer that is missing or not provisioned", { customerId, count: rows.length });
        continue;
      }

      const tenantDs = await tenantConnectionManager.getConnection(customer);
      const levelsFor = makeWarningLookup();

      for (const row of rows) {
        try {
          await evaluateInstance(tenantDs, customer, row, levelsFor);
        } catch (err) {
          logger.error("SLA worker: failed to evaluate one SLA instance — continuing with the rest", {
            slaInstanceId: row.slaInstanceId,
            ticketId: row.ticketId,
            error: err instanceof Error ? err.message : err,
          });
        }
      }
    } catch (err) {
      logger.error("SLA worker: failed to process a customer's due SLA instances — continuing with other customers", {
        customerId,
        error: err instanceof Error ? err.message : err,
      });
    }
  }
}

/**
 * One tick: development plan §1.3's "one cheap, indexed master-store query
 * ... and only *then* opens the specific tenant connection(s) it actually
 * needs." Rows are grouped by customer first so a tenant with several
 * due/at-risk instances gets exactly one `getConnection()` call per tick,
 * not one per instance.
 *
 * Every per-customer and per-instance step is individually try/caught so
 * one bad row (a customer whose tenant connection is temporarily
 * unreachable, a single corrupt instance) never stops the rest of the tick
 * from running — same "isolate the failure, keep going" discipline
 * `runTenantMigrations.ts --all` already established for a very similar
 * "iterate every tenant" shape.
 */
export async function runSlaWorkerTick(batchSize = SLA_WORKER_BATCH_SIZE): Promise<void> {
  // Keyset pages over the active rows only, so memory and query size stay flat as instances grow.
  let lastId: string | null = null;
  for (;;) {
    let rows: SlaInstanceIndex[];
    try {
      rows = await AppDataSource.getRepository(SlaInstanceIndex).find({
        where: lastId ? { isActive: true, slaInstanceId: MoreThan(lastId) } : { isActive: true },
        order: { slaInstanceId: "ASC" },
        take: batchSize,
      });
    } catch (err) {
      logger.error("SLA worker: failed to load active SLA instance index rows", { error: err instanceof Error ? err.message : err });
      return;
    }
    if (rows.length > 0) await evaluateBatch(rows);
    if (rows.length < batchSize) return;
    lastId = rows[rows.length - 1].slaInstanceId;
  }
}

let timer: ReturnType<typeof setInterval> | null = null;

/**
 * Development plan §1.3: "an in-process `setInterval`-based worker, started
 * from `server.ts` alongside the Express app, gated by
 * `SLA_WORKER_ENABLED`/`SLA_WORKER_INTERVAL_MS` so it can be disabled in a
 * horizontally-scaled deployment in favor of exactly one designated
 * instance." Idempotent — calling this twice (e.g. a hot-reload in dev)
 * never starts a second overlapping interval.
 */
export function startSlaWorker(): void {
  if (!env.SLA_WORKER_ENABLED) {
    logger.info("SLA worker disabled (SLA_WORKER_ENABLED=false)");
    return;
  }
  if (timer) return;

  logger.info(`SLA worker starting (interval ${env.SLA_WORKER_INTERVAL_MS}ms)`);
  timer = setInterval(() => {
    void runSlaWorkerTick().catch((err) => {
      logger.error("SLA worker tick threw unexpectedly", { error: err instanceof Error ? err.message : err });
    });
  }, env.SLA_WORKER_INTERVAL_MS);
}

export function stopSlaWorker(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
