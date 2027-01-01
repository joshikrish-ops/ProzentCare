import { DataSource, EntityManager, IsNull } from "typeorm";
import { AppDataSource } from "../../database/data-source";
import { Customer } from "../../entities/master/Customer";
import { Priority } from "../../entities/master/Priority";
import { Ticket } from "../../entities/tenant/Ticket";
import { SlaInstance } from "../../entities/tenant/SlaInstance";
import { SlaPause } from "../../entities/tenant/SlaPause";
import { SlaEvent, SlaEventType } from "../../entities/tenant/SlaEvent";
import { SlaState } from "../../entities/master/SlaInstanceIndex";
import { slaInstanceRepository } from "./slaInstance.repository";
import { slaInstanceIndexService } from "./slaInstanceIndexService";
import { slaPolicyResolver, ResolvedSla } from "./slaPolicyResolver";
import { logger } from "../../config/logger";
import { loadCalendarConfig } from "../business-calendars/calendarConfig";
import { businessHoursCalculator } from "../business-calendars/businessHoursCalculator";
import { slaNotifier } from "./slaNotifier";
import { auditSla } from "./slaAudit";
import { AUDIT_ACTIONS } from "../audit/auditLog.types";

/** `DataSource` outside a transaction, or the `EntityManager` handed to a `ds.transaction(async (manager) => ...)` callback — same convention `slaInstance.repository.ts`'s own `DsOrManager` establishes, since every lifecycle transition below does its tenant-store writes inside one local transaction. */
type DsOrManager = DataSource | EntityManager;

export interface PauseDimensions {
  response: boolean;
  resolution: boolean;
}
const BOTH: PauseDimensions = { response: true, resolution: true };

const TERMINAL_STATES: ReadonlySet<SlaState> = new Set(["COMPLETED", "BREACHED", "CANCELLED"]);

function minutesBetween(earlier: Date, later: Date): number {
  return Math.max(0, Math.round((later.getTime() - earlier.getTime()) / 60000));
}

/** The two fields every ticket denormalizes from its active `SlaInstance` (`Ticket.ts`'s own "Sprint 22 keeps it in sync" doc comment). Written inside the same tenant-store transaction as the `SlaInstance` change itself, so the two can never drift out of sync with each other — only the cross-store `SlaInstanceIndex` sync afterward is best-effort. */
async function syncTicketDenormalizedState(ds: DsOrManager, ticketId: string, instance: SlaInstance): Promise<void> {
  await ds.getRepository(Ticket).update({ id: ticketId }, { slaResponseState: instance.responseState, slaResolutionState: instance.resolutionState });
}

/**
 * Writes an idempotent `SlaEvent` row. Checks for an existing
 * `(slaInstance, eventType, threshold)` row first (the normal, non-racy
 * path — this worker/service runs as a single `setInterval` process per the
 * development plan's §1.3 "one designated instance" deployment model), and
 * additionally swallows a duplicate-key error from the `save()` itself as a
 * defense-in-depth guard against the rare case of two overlapping calls
 * (e.g. a slow tick still running when the next one starts). Returns
 * whether a row was actually written.
 */
async function writeEventOnce(ds: DsOrManager, instance: SlaInstance, eventType: SlaEventType, threshold: number, occurredAt: Date): Promise<boolean> {
  const repo = ds.getRepository(SlaEvent);
  const existing = await repo.findOne({ where: { slaInstance: { id: instance.id }, eventType, threshold } });
  if (existing) return false;

  try {
    await repo.save(repo.create({ slaInstance: instance, eventType, threshold, occurredAt }));
    return true;
  } catch (err) {
    logger.debug("SLA event already recorded (race-safe skip)", {
      slaInstanceId: instance.id,
      eventType,
      threshold,
      error: err instanceof Error ? err.message : err,
    });
    return false;
  }
}

/**
 * Phase 2 PRD — Sprint 22 "SLA Lifecycle": the state-transition primitives
 * for an `SlaInstance` (development plan §1.3/§1.4). Sprint 21 shipped
 * `SlaInstance` creation (always `NOT_STARTED`) and left "Sprint 22 owns
 * transitioning them onward" as an explicit note on `SlaState` usage — this
 * module is that owner. Every function here is best-effort/non-blocking
 * from its caller's point of view (same "a side effect never blocks the
 * primary mutation" discipline Sprint 8 established for notifications):
 * `tickets.service.ts` calls these *after* its own ticket-mutation
 * transaction has already committed, and wraps each call in its own
 * try/catch so an SLA-lifecycle failure never turns a successful status
 * change/comment/reopen into a 500.
 *
 * Each function below wraps its own tenant-store writes (the `SlaInstance`
 * row, the ticket's two denormalized `sla*State` columns, and any
 * `SlaPause`/`SlaEvent` rows) in one local transaction for real atomicity —
 * separate from the ticket's own transaction, since by the time these run
 * that transaction has already committed. The cross-store
 * `SlaInstanceIndex` sync that follows stays outside that transaction and
 * best-effort, same as every other master/tenant projection in this
 * codebase (§1.9: no distributed transaction available).
 */
export const slaLifecycleService = {
  /**
   * Transitions a freshly-created instance's `NOT_STARTED` states to
   * `RUNNING` — called once, right after `SlaInstance` creation, from both
   * `tickets.service.ts`'s `create()` (cycle 1) and `reopenCycle()` below
   * (cycle N+1). A no-op (not an error) if the instance is somehow already
   * past `NOT_STARTED` — defensive, since nothing else should call this.
   */
  async start(ds: DataSource, ticketId: string, instance: SlaInstance): Promise<void> {
    if (instance.responseState !== "NOT_STARTED" && instance.resolutionState !== "NOT_STARTED") return;

    const now = new Date();
    await ds.transaction(async (manager) => {
      const repo = manager.getRepository(SlaInstance);
      if (instance.responseState === "NOT_STARTED") instance.responseState = "RUNNING";
      if (instance.resolutionState === "NOT_STARTED") instance.resolutionState = "RUNNING";
      await repo.save(instance);
      await syncTicketDenormalizedState(manager, ticketId, instance);
    });

    await slaInstanceIndexService.patch(instance.id, {
      responseState: instance.responseState,
      resolutionState: instance.resolutionState,
    });

    logger.info("SLA instance started", { slaInstanceId: instance.id, ticketId, at: now.toISOString() });
  },

  /**
   * PRD/development plan §1.3 pause — called from `changeStatus()` when a
   * ticket moves onto a `Status.pausesSla` status it wasn't already on. A
   * no-op when there's no active instance, the instance has nothing left
   * running to pause (both dimensions already terminal), or an open pause
   * interval already exists for it (moving between two `pausesSla`
   * statuses back-to-back must not open a second overlapping pause).
   *
   * `threshold` on the `SlaEvent` row is this instance's 1-based pause
   * *occurrence number* (how many times it has ever been paused), not a
   * percentage — a documented Sprint 22 judgment call: `SlaEvent.ts`'s own
   * doc comment assumed `PAUSED`/`RESUMED` fire at most once per instance
   * (sentinel `threshold: 0`), but a real ticket can toggle a `pausesSla`
   * status on and off many times over its lifetime (e.g. "Pending
   * Customer" -> back -> "Pending Customer" again), and the unique
   * `(slaInstance, eventType, threshold)` index would silently swallow
   * every pause/resume after the first if `threshold` stayed `0`. Reusing
   * the existing column as an occurrence counter needs no schema change and
   * keeps every pause/resume this instance ever goes through in the event
   * log; `SlaPause` itself (no uniqueness constraint) already carries the
   * authoritative multi-interval history this indexes into.
   */
  /**
   * Pauses the chosen dimensions. Both together share one interval row; a single
   * dimension gets its own, so each can resume independently.
   */
  async pause(
    ds: DataSource,
    ticket: Ticket,
    reason: string,
    at: Date = new Date(),
    dims: PauseDimensions = BOTH,
  ): Promise<void> {
    const instance = await slaInstanceRepository.findActiveForTicket(ds, ticket.id);
    if (!instance) return;

    const targets = (["response", "resolution"] as const).filter((d) => dims[d] && instance[`${d}State`] === "RUNNING");
    // A pause with nothing left running is still recorded once, so the history shows it.
    const idle = (["response", "resolution"] as const).every((d) => instance[`${d}State`] !== "PAUSED");
    if (targets.length === 0) {
      const nothingLeft = TERMINAL_STATES.has(instance.responseState) && TERMINAL_STATES.has(instance.resolutionState);
      if (nothingLeft || !idle) return;
    }

    await ds.transaction(async (manager) => {
      const pauseRepo = manager.getRepository(SlaPause);
      const occurrence = (await pauseRepo.count({ where: { slaInstance: { id: instance.id } } })) + 1;
      const dimension = targets.length === 1 ? targets[0] : null;
      await pauseRepo.save(pauseRepo.create({ slaInstance: instance, pausedAt: at, reason, dimension }));

      for (const d of targets) instance[`${d}State`] = "PAUSED";
      await manager.getRepository(SlaInstance).save(instance);

      await writeEventOnce(manager, instance, "PAUSED", occurrence, at);
      await syncTicketDenormalizedState(manager, ticket.id, instance);
    });

    await slaInstanceIndexService.patch(instance.id, {
      responseState: instance.responseState,
      resolutionState: instance.resolutionState,
    });

    await auditSla(AUDIT_ACTIONS.SLA_PAUSED, ticket.id, { reason, dimensions: targets });

    logger.info("SLA instance paused", { slaInstanceId: instance.id, ticketId: ticket.id, reason });
  },

  /**
   * Resumes the chosen dimensions. The time that was left at the pause is what is
   * left afterwards, counted in working minutes for business-hours policies.
   */
  async resume(ds: DataSource, ticket: Ticket, at: Date = new Date(), dims: PauseDimensions = BOTH): Promise<void> {
    const instance = await slaInstanceRepository.findActiveForTicket(ds, ticket.id);
    if (!instance) return;

    const pauseRepo = ds.getRepository(SlaPause);
    const open = await pauseRepo.find({ where: { slaInstance: { id: instance.id }, resumedAt: IsNull() } });
    const closing = open.filter((p) => !p.dimension || dims[p.dimension as keyof PauseDimensions]);
    if (closing.length === 0) return;

    const calendar =
      instance.calculationMode === "business_hours" && instance.businessCalendarId
        ? await loadCalendarConfig(instance.businessCalendarId)
        : null;
    const pausedAtFor = (d: "response" | "resolution") => closing.find((p) => !p.dimension || p.dimension === d)?.pausedAt;

    const resumed: Array<"response" | "resolution"> = [];
    for (const d of ["response", "resolution"] as const) {
      const pausedAt = pausedAtFor(d);
      if (!dims[d] || !pausedAt || instance[`${d}State`] !== "PAUSED") continue;
      const dueAt = instance[`${d}DueAt`];
      if (dueAt) {
        instance[`${d}DueAt`] = calendar
          ? businessHoursCalculator.addBusinessMinutes(at, businessHoursCalculator.businessMinutesBetween(pausedAt, dueAt, calendar), calendar)
          : new Date(dueAt.getTime() + minutesBetween(pausedAt, at) * 60000);
      }
      instance[`${d}State`] = "RUNNING";
      resumed.push(d);
    }

    // Total paused time follows the resolution clock, or the response clock when it was the only one paused.
    const countFrom = resumed.includes("resolution")
      ? pausedAtFor("resolution")
      : instance.resolutionState !== "PAUSED"
        ? pausedAtFor("response")
        : undefined;
    const pausedMinutes = !countFrom
      ? 0
      : calendar
        ? businessHoursCalculator.businessMinutesBetween(countFrom, at, calendar)
        : minutesBetween(countFrom, at);

    await ds.transaction(async (manager) => {
      for (const pause of closing) {
        pause.resumedAt = at;
        await manager.getRepository(SlaPause).save(pause);
        // A shared interval only partly resumed carries on for the other dimension.
        const remaining = (["response", "resolution"] as const).find((d) => !dims[d] && instance[`${d}State`] === "PAUSED");
        if (!pause.dimension && remaining) {
          await manager
            .getRepository(SlaPause)
            .save(manager.getRepository(SlaPause).create({ slaInstance: instance, pausedAt: pause.pausedAt, reason: pause.reason, dimension: remaining }));
        }
      }
      instance.totalPausedMinutes += pausedMinutes;
      await manager.getRepository(SlaInstance).save(instance);

      const occurrence = await manager.getRepository(SlaPause).count({ where: { slaInstance: { id: instance.id } } });
      await writeEventOnce(manager, instance, "RESUMED", occurrence, at);
      await syncTicketDenormalizedState(manager, ticket.id, instance);
    });

    await slaInstanceIndexService.patch(instance.id, {
      responseState: instance.responseState,
      resolutionState: instance.resolutionState,
      responseDueAt: instance.responseDueAt ?? null,
      resolutionDueAt: instance.resolutionDueAt ?? null,
      pausedMinutes: instance.totalPausedMinutes,
    });

    await auditSla(AUDIT_ACTIONS.SLA_RESUMED, ticket.id, { pausedMinutes, dimensions: resumed });

    logger.info("SLA instance resumed", { slaInstanceId: instance.id, ticketId: ticket.id, pausedMinutes, resumed });
  },

  /** Records the first response. One that arrives after its due time is a breach, whether or not the worker has run. */
  async completeResponse(ds: DataSource, ticket: Ticket, at: Date = new Date()): Promise<void> {
    const instance = await slaInstanceRepository.findActiveForTicket(ds, ticket.id);
    if (!instance || instance.respondedAt) return;
    if (!["RUNNING", "PAUSED", "BREACHED"].includes(instance.responseState)) return;

    const late = instance.responseState === "RUNNING" && instance.responseDueAt != null && at > instance.responseDueAt;
    await ds.transaction(async (manager) => {
      instance.respondedAt = at;
      if (late) {
        instance.responseState = "BREACHED";
        instance.responseBreachedAt = instance.responseDueAt;
        await writeEventOnce(manager, instance, "RESPONSE_BREACH", 0, at);
      } else if (instance.responseState !== "BREACHED") {
        instance.responseState = "COMPLETED";
      }
      await manager.getRepository(SlaInstance).save(instance);
      await syncTicketDenormalizedState(manager, ticket.id, instance);
    });

    await slaInstanceIndexService.patch(instance.id, { responseState: instance.responseState, respondedAt: at });

    logger.info("SLA response recorded", { slaInstanceId: instance.id, ticketId: ticket.id, state: instance.responseState });
  },

  /**
   * Ends the cycle when the ticket is resolved. `isActive` — not the resolution
   * state — decides whether there is a cycle to close, so one the worker already
   * flagged BREACHED is still closed and stays BREACHED.
   */
  async completeResolution(ds: DataSource, ticket: Ticket, at: Date = new Date()): Promise<void> {
    const instance = await slaInstanceRepository.findActiveForTicket(ds, ticket.id);
    if (!instance) return;
    if (!instance.isActive) return;

    const overdue = (state: SlaState, due?: Date | null) => state === "RUNNING" && due != null && at > due;

    await ds.transaction(async (manager) => {
      if (overdue(instance.resolutionState, instance.resolutionDueAt)) {
        instance.resolutionState = "BREACHED";
        instance.resolutionBreachedAt = instance.resolutionDueAt;
        await writeEventOnce(manager, instance, "RESOLUTION_BREACH", 0, at);
      } else if (instance.resolutionState !== "BREACHED") {
        instance.resolutionState = "COMPLETED";
      }
      instance.resolvedAt = at;
      if (overdue(instance.responseState, instance.responseDueAt)) {
        instance.responseState = "BREACHED";
        instance.responseBreachedAt = instance.responseDueAt;
        await writeEventOnce(manager, instance, "RESPONSE_BREACH", 0, at);
      } else if (["NOT_STARTED", "RUNNING", "PAUSED"].includes(instance.responseState)) {
        instance.responseState = "CANCELLED";
      }
      instance.isActive = false;
      await manager.getRepository(SlaInstance).save(instance);

      await writeEventOnce(manager, instance, "COMPLETED", 0, at);
      await syncTicketDenormalizedState(manager, ticket.id, instance);
    });

    await slaInstanceIndexService.patch(instance.id, {
      responseState: instance.responseState,
      resolutionState: instance.resolutionState,
      resolvedAt: at,
      isActive: false,
    });

    await auditSla(AUDIT_ACTIONS.SLA_COMPLETED, ticket.id, { resolutionState: instance.resolutionState });

    logger.info("SLA resolution completed", { slaInstanceId: instance.id, ticketId: ticket.id });
  },

  async reopenCycle(ds: DataSource, customer: Customer, ticket: Ticket): Promise<void> {
    const previous = await slaInstanceRepository.findActiveForTicket(ds, ticket.id);
    if (previous) {
      const previousNeedsClosing = !TERMINAL_STATES.has(previous.responseState) || !TERMINAL_STATES.has(previous.resolutionState) || previous.isActive;
      if (previousNeedsClosing) {
        const at = new Date();
        await ds.transaction(async (manager) => {
          if (!TERMINAL_STATES.has(previous.responseState)) previous.responseState = "CANCELLED";
          if (!TERMINAL_STATES.has(previous.resolutionState)) previous.resolutionState = "CANCELLED";
          previous.isActive = false;
          await manager.getRepository(SlaInstance).save(previous);
          await writeEventOnce(manager, previous, "CANCELLED", 0, at);
        });
        await slaInstanceIndexService.patch(previous.id, {
          responseState: previous.responseState,
          resolutionState: previous.resolutionState,
          isActive: false,
        });
        logger.warn("SLA instance was still open at reopen time — force-closed before starting a new cycle", {
          slaInstanceId: previous.id,
          ticketId: ticket.id,
        });
      }
    }

    let resolvedSla: ResolvedSla | null;
    try {
      resolvedSla = await slaPolicyResolver.resolve(
        {
          customerId: customer.id,
          applicationId: ticket.applicationId,
          ticketTypeId: ticket.ticketTypeId,
          severityId: ticket.severityId,
          priorityId: ticket.priorityId,
        },
        new Date(),
      );
    } catch (err) {
      logger.error("SLA policy resolution failed on reopen — the reopened ticket will have no SLA attached for its new cycle", {
        ticketId: ticket.id,
        error: err instanceof Error ? err.message : err,
      });
      resolvedSla = null;
    }

    if (!resolvedSla) {
      await ds
        .getRepository(Ticket)
        .update({ id: ticket.id }, { slaPolicyId: null, slaResponseState: "NOT_ASSIGNED", slaResolutionState: "NOT_ASSIGNED" });
      await slaNotifier.onNoPolicy(customer, ticket);
      return;
    }

    const cycleNumber = await slaInstanceRepository.nextCycleNumber(ds, ticket.id);
    const newInstance = await ds.transaction(async (manager) => {
      const created = manager.getRepository(SlaInstance).create({
        ticket,
        cycleNumber,
        slaPolicyId: resolvedSla.slaPolicyId,
        slaPolicyVersionId: resolvedSla.slaPolicyVersionId,
        priorityIdAtCreation: ticket.priorityId,
        responseTimeMinutes: resolvedSla.responseTimeMinutes,
        resolutionTimeMinutes: resolvedSla.resolutionTimeMinutes,
        responseDueAt: resolvedSla.responseDueAt,
        resolutionDueAt: resolvedSla.resolutionDueAt,
        calculationMode: resolvedSla.calculationMode,
        businessCalendarId: resolvedSla.businessCalendarId,
        isActive: true,
      } as SlaInstance);
      const saved = await manager.getRepository(SlaInstance).save(created);
      await manager.getRepository(Ticket).update({ id: ticket.id }, { slaPolicyId: resolvedSla.slaPolicyId });
      return saved;
    });

    const priority = await AppDataSource.getRepository(Priority).findOne({ where: { id: ticket.priorityId } });

    await slaInstanceIndexService.upsert({
      slaInstanceId: newInstance.id,
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      customerId: customer.id,
      customerName: customer.name,
      slaPolicyId: resolvedSla.slaPolicyId,
      slaPolicyVersionId: resolvedSla.slaPolicyVersionId,
      priorityId: ticket.priorityId,
      priorityCode: priority?.code ?? "?",
      responseState: "NOT_STARTED",
      resolutionState: "NOT_STARTED",
      responseDueAt: resolvedSla.responseDueAt,
      resolutionDueAt: resolvedSla.resolutionDueAt,
      responseTargetMinutes: resolvedSla.responseTimeMinutes,
      resolutionTargetMinutes: resolvedSla.resolutionTimeMinutes,
      isActive: true,
    });

    await slaLifecycleService.start(ds, ticket.id, newInstance);

    logger.info("SLA reopen cycle started", { ticketId: ticket.id, slaInstanceId: newInstance.id, cycleNumber });
  },
};
