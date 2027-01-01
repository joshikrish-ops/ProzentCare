/**
 * Sprint 22 unit coverage for `sla-worker.ts`'s per-tick evaluation logic —
 * mocks every external boundary (`AppDataSource`, `tenantConnectionManager`,
 * `customersRepository`, `slaInstanceIndexService`) the way
 * `slaPolicyResolver.test.ts` mocks its own, so `runSlaWorkerTick()` can be
 * exercised end-to-end against an in-memory tenant "connection" without a
 * real DB — the interesting behavior here (breach vs. warning vs. "leave it
 * alone", idempotency across two ticks) is the worker's own decision logic,
 * not anything a real TypeORM round-trip would exercise differently.
 */
import { runSlaWorkerTick } from "../../src/modules/sla/workers/sla-worker";
import { AppDataSource } from "../../src/database/data-source";
import { customersRepository } from "../../src/modules/customers/customers.repository";
import { tenantConnectionManager } from "../../src/database/tenant-connection-manager";
import { slaInstanceIndexService } from "../../src/modules/sla/slaInstanceIndexService";
import { escalationEvaluator } from "../../src/modules/escalation-rules/escalationEvaluator";

jest.mock("../../src/database/data-source");
jest.mock("../../src/modules/customers/customers.repository");
jest.mock("../../src/database/tenant-connection-manager");
jest.mock("../../src/modules/sla/slaInstanceIndexService");
// Sprint 25 (Automatic Escalation) — this worker now hands off to the
// evaluator whenever a warning/breach fires or a dimension sits BREACHED;
// mocked out here the same way every other cross-module boundary above is,
// since the evaluator's own rule-matching logic has its own unit coverage
// (`escalationRuleResolver.test.ts`) and doesn't need re-exercising through
// the worker's ticks.
jest.mock("../../src/modules/escalation-rules/escalationEvaluator");

const mockedMasterGetRepository = AppDataSource.getRepository as jest.Mock;
const mockedFindCustomerById = customersRepository.findById as jest.Mock;
const mockedGetConnection = tenantConnectionManager.getConnection as jest.Mock;
const mockedIndexPatch = slaInstanceIndexService.patch as jest.Mock;
const mockedEvaluateEventTrigger = escalationEvaluator.evaluateEventTrigger as jest.Mock;
const mockedEvaluateBreachDuration = escalationEvaluator.evaluateBreachDuration as jest.Mock;

function indexRow(overrides: Record<string, unknown> = {}) {
  return {
    slaInstanceId: "instance-1",
    ticketId: "ticket-1",
    ticketNumber: "TCK-1",
    customerId: "cust-1",
    customerName: "Acme",
    slaPolicyId: "policy-1",
    slaPolicyVersionId: "version-1",
    priorityId: "priority-1",
    priorityCode: "P1",
    responseState: "RUNNING",
    resolutionState: "RUNNING",
    isActive: true,
    ...overrides,
  };
}

function instanceRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "instance-1",
    slaPolicyVersionId: "version-1",
    priorityIdAtCreation: "priority-1",
    responseTimeMinutes: 60,
    resolutionTimeMinutes: 240,
    responseState: "RUNNING",
    resolutionState: "RUNNING",
    responseDueAt: null,
    resolutionDueAt: null,
    isActive: true,
    ...overrides,
  };
}

/** A tiny fake tenant `DataSource`: `SlaInstance.findOne` returns the one seeded instance, `SlaEvent` tracks what's been written (and enforces the same idempotency the real unique index would), `Ticket.update` just records the call. */
function makeFakeTenantDs(instance: ReturnType<typeof instanceRow>) {
  const events: { eventType: string; threshold: number }[] = [];
  const ticketUpdates: unknown[] = [];

  return {
    getRepository: (entity: { name: string }) => {
      if (entity.name === "SlaInstance") {
        return {
          findOne: jest.fn().mockResolvedValue(instance),
          save: jest.fn().mockImplementation((row) => Promise.resolve(Object.assign(instance, row))),
        };
      }
      if (entity.name === "SlaEvent") {
        return {
          findOne: jest.fn().mockImplementation(({ where }: { where: { eventType: string; threshold: number } }) =>
            Promise.resolve(events.find((e) => e.eventType === where.eventType && e.threshold === where.threshold) ?? null),
          ),
          create: jest.fn().mockImplementation((data) => data),
          save: jest.fn().mockImplementation((data) => {
            events.push({ eventType: data.eventType, threshold: data.threshold });
            return Promise.resolve(data);
          }),
        };
      }
      if (entity.name === "Ticket") {
        return {
          update: jest.fn().mockImplementation((criteria, partial) => ticketUpdates.push({ criteria, partial })),
          // Sprint 25 — `evaluateInstance` fetches the ticket once it has an
          // escalation trigger to consider; a minimal stand-in is enough
          // since the evaluator itself is mocked out in this file.
          findOne: jest.fn().mockResolvedValue({ id: "ticket-1", slaPolicyId: "policy-1", supportLevelId: null }),
        };
      }
      throw new Error(`Unexpected entity in test: ${entity.name}`);
    },
    events,
    ticketUpdates,
  };
}

beforeEach(() => {
  jest.resetAllMocks();
  mockedFindCustomerById.mockResolvedValue({ id: "cust-1", provisioningStatus: "provisioned" });
  mockedIndexPatch.mockResolvedValue(undefined);
  mockedEvaluateEventTrigger.mockResolvedValue(undefined);
  mockedEvaluateBreachDuration.mockResolvedValue(undefined);
});

describe("runSlaWorkerTick", () => {
  it("breaches a response dimension whose due date has passed, and does not touch resolution", async () => {
    const now = new Date("2026-06-01T12:00:00.000Z");
    jest.useFakeTimers().setSystemTime(now);

    mockedMasterGetRepository.mockImplementation((entity: { name: string }) => {
      if (entity.name === "SlaInstanceIndex") return { find: jest.fn().mockResolvedValue([indexRow()]) };
      if (entity.name === "SlaPolicyRule") return { findOne: jest.fn().mockResolvedValue({ warningThresholdPercent: null }) };
      throw new Error(`Unexpected entity in test: ${entity.name}`);
    });

    const instance = instanceRow({
      responseDueAt: new Date("2026-06-01T11:00:00.000Z"), // already past due
      resolutionDueAt: new Date("2026-06-01T20:00:00.000Z"), // nowhere near due
    });
    const fakeDs = makeFakeTenantDs(instance);
    mockedGetConnection.mockResolvedValue(fakeDs);

    await runSlaWorkerTick();

    expect(instance.responseState).toBe("BREACHED");
    expect(instance.resolutionState).toBe("RUNNING");
    expect(fakeDs.events).toEqual([{ eventType: "RESPONSE_BREACH", threshold: 0 }]);
    expect(fakeDs.ticketUpdates).toHaveLength(1);
    expect(mockedIndexPatch).toHaveBeenCalledWith("instance-1", { responseState: "BREACHED", resolutionState: "RUNNING" });

    // Sprint 25 — a brand-new breach hands off to the evaluator for
    // SLA_BREACH, and separately for a breach-duration check since the
    // response dimension now sits BREACHED (never for resolution, which
    // never breached).
    expect(mockedEvaluateEventTrigger).toHaveBeenCalledWith(fakeDs, expect.objectContaining({ id: "cust-1" }), expect.objectContaining({ id: "ticket-1" }), "SLA_BREACH");
    expect(mockedEvaluateEventTrigger).not.toHaveBeenCalledWith(expect.anything(), expect.anything(), expect.anything(), "SLA_WARNING");
    expect(mockedEvaluateBreachDuration).toHaveBeenCalledWith(fakeDs, expect.objectContaining({ id: "cust-1" }), expect.objectContaining({ id: "ticket-1" }), instance, "response", now);
    expect(mockedEvaluateBreachDuration).not.toHaveBeenCalledWith(expect.anything(), expect.anything(), expect.anything(), expect.anything(), "resolution", expect.anything());

    jest.useRealTimers();
  });

  it("writes a warning event once the warning threshold has elapsed, without changing state or re-firing on a second tick", async () => {
    const now = new Date("2026-06-01T12:48:00.000Z"); // 80% of a 60-minute window from 11:48 due at 12:48... see due date below
    jest.useFakeTimers().setSystemTime(now);

    mockedMasterGetRepository.mockImplementation((entity: { name: string }) => {
      if (entity.name === "SlaInstanceIndex") return { find: jest.fn().mockResolvedValue([indexRow()]) };
      if (entity.name === "SlaPolicyRule") return { findOne: jest.fn().mockResolvedValue({ warningThresholdPercent: 80 }) };
      throw new Error(`Unexpected entity in test: ${entity.name}`);
    });

    // 60-minute response window, due at 13:00 -> 80% elapsed at 12:48.
    const instance = instanceRow({
      responseDueAt: new Date("2026-06-01T13:00:00.000Z"),
      resolutionDueAt: new Date("2026-06-02T00:00:00.000Z"),
    });
    const fakeDs = makeFakeTenantDs(instance);
    mockedGetConnection.mockResolvedValue(fakeDs);

    await runSlaWorkerTick();
    expect(instance.responseState).toBe("RUNNING"); // a warning never changes state
    expect(fakeDs.events).toEqual([{ eventType: "RESPONSE_WARNING", threshold: 80 }]);
    // A warning alone doesn't change instance state, so the worker never
    // calls `save()`/`patch()` for it — nothing to persist.
    expect(mockedIndexPatch).not.toHaveBeenCalled();
    // Sprint 25 — a brand-new warning still hands off to the evaluator for
    // SLA_WARNING, even though nothing about the instance's own state changed.
    expect(mockedEvaluateEventTrigger).toHaveBeenCalledWith(fakeDs, expect.objectContaining({ id: "cust-1" }), expect.objectContaining({ id: "ticket-1" }), "SLA_WARNING");
    expect(mockedEvaluateBreachDuration).not.toHaveBeenCalled();

    // A second tick at the same moment must not fire the same warning twice,
    // and — since nothing new fired and nothing is BREACHED — must skip the
    // evaluator entirely rather than re-checking a routine non-event.
    await runSlaWorkerTick();
    expect(fakeDs.events).toHaveLength(1);
    expect(mockedEvaluateEventTrigger).toHaveBeenCalledTimes(1);

    jest.useRealTimers();
  });

  it("leaves a dimension alone once it is no longer RUNNING (e.g. PAUSED)", async () => {
    const now = new Date("2026-06-01T12:00:00.000Z");
    jest.useFakeTimers().setSystemTime(now);

    mockedMasterGetRepository.mockImplementation((entity: { name: string }) => {
      if (entity.name === "SlaInstanceIndex") return { find: jest.fn().mockResolvedValue([indexRow({ responseState: "PAUSED" })]) };
      if (entity.name === "SlaPolicyRule") return { findOne: jest.fn().mockResolvedValue({ warningThresholdPercent: 80 }) };
      throw new Error(`Unexpected entity in test: ${entity.name}`);
    });

    const instance = instanceRow({
      responseState: "PAUSED",
      responseDueAt: new Date("2026-06-01T11:00:00.000Z"), // "past due", but paused — must not breach
      resolutionDueAt: new Date("2026-06-02T00:00:00.000Z"),
    });
    const fakeDs = makeFakeTenantDs(instance);
    mockedGetConnection.mockResolvedValue(fakeDs);

    await runSlaWorkerTick();

    expect(instance.responseState).toBe("PAUSED");
    expect(fakeDs.events).toHaveLength(0);
    // Nothing fired and nothing is BREACHED, so the evaluator (and the
    // `Ticket.findOne` fetch it would need) is never reached.
    expect(mockedEvaluateEventTrigger).not.toHaveBeenCalled();
    expect(mockedEvaluateBreachDuration).not.toHaveBeenCalled();

    jest.useRealTimers();
  });

  it("skips a customer that is missing or not yet provisioned, without throwing", async () => {
    mockedMasterGetRepository.mockImplementation((entity: { name: string }) => {
      if (entity.name === "SlaInstanceIndex") return { find: jest.fn().mockResolvedValue([indexRow()]) };
      throw new Error(`Unexpected entity in test: ${entity.name}`);
    });
    mockedFindCustomerById.mockResolvedValue(null);

    await expect(runSlaWorkerTick()).resolves.toBeUndefined();
    expect(mockedGetConnection).not.toHaveBeenCalled();
  });
});
