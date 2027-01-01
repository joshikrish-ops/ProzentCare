/**
 * Sprint 22 unit coverage for `slaLifecycleService.ts`'s state-transition
 * logic — same "no real DB connection" shape as `slaPolicyResolver.test.ts`
 * (Sprint 21), but since every function here takes its tenant `ds` as a
 * parameter (rather than reaching for a module-level singleton the way
 * `slaPolicyResolver` reaches for the master `AppDataSource`), the tenant
 * side is faked with a small in-memory `DataSource`-shaped object instead
 * of `jest.mock()`. Only the master-store `AppDataSource` (used by
 * `slaInstanceIndexService`'s cross-store sync) is jest-mocked, as a no-op —
 * this suite is about the tenant-side state machine, not the cross-store
 * projection (that's exercised by the integration suite instead).
 */
import { IsNull } from "typeorm";
import { slaLifecycleService } from "../../src/modules/sla/slaLifecycle.service";
import { SlaInstance } from "../../src/entities/tenant/SlaInstance";
import { SlaPause } from "../../src/entities/tenant/SlaPause";
import { SlaEvent } from "../../src/entities/tenant/SlaEvent";
import { Ticket } from "../../src/entities/tenant/Ticket";
import { AppDataSource } from "../../src/database/data-source";

jest.mock("../../src/database/data-source");
const mockedGetRepository = AppDataSource.getRepository as jest.Mock;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Where = Record<string, any>;

function matches(row: Record<string, unknown>, where: Where): boolean {
  return Object.entries(where).every(([key, expected]) => {
    const actual = row[key];
    if (expected instanceof Object && "type" in (expected as object) && (expected as { type: string }).type === "isNull") {
      return actual === null || actual === undefined;
    }
    if (expected && typeof expected === "object" && "id" in expected) {
      return (actual as { id?: string } | undefined)?.id === (expected as { id: string }).id;
    }
    return actual === expected;
  });
}

/** A minimal in-memory stand-in for a TypeORM `Repository<T>`, just enough surface for `slaLifecycleService.ts`'s own calls (`findOne`, `count`, `create`, `save`, `update`). */
class FakeRepo<T extends { id?: string }> {
  rows: T[] = [];
  private nextId = 1;

  create(partial: Partial<T>): T {
    return { ...partial } as T;
  }

  async findOne(opts: { where: Where }): Promise<T | null> {
    return this.rows.find((r) => matches(r as unknown as Record<string, unknown>, opts.where)) ?? null;
  }

  async find(opts: { where: Where }): Promise<T[]> {
    return this.rows.filter((r) => matches(r as unknown as Record<string, unknown>, opts.where));
  }

  async count(opts: { where: Where }): Promise<number> {
    return this.rows.filter((r) => matches(r as unknown as Record<string, unknown>, opts.where)).length;
  }

  async save(entity: T): Promise<T> {
    if (!entity.id) {
      entity.id = `id-${this.nextId++}`;
      this.rows.push(entity);
    } else if (!this.rows.includes(entity)) {
      // Re-saving an entity object already tracked by reference is a no-op
      // (the object in `rows` and the object passed in are the same
      // reference for every call site in `slaLifecycleService.ts`); this
      // branch only matters if a *copy* with a pre-set id is saved.
      const idx = this.rows.findIndex((r) => r.id === entity.id);
      if (idx >= 0) this.rows[idx] = entity;
      else this.rows.push(entity);
    }
    return entity;
  }

  async update(criteria: { id: string }, partial: Partial<T>): Promise<void> {
    const row = this.rows.find((r) => r.id === criteria.id);
    if (row) Object.assign(row, partial);
    else this.rows.push({ id: criteria.id, ...partial } as T);
  }
}

/** Fakes just enough of `DataSource`/`EntityManager` for `slaLifecycleService.ts`: `getRepository()` (dispatched by entity class) and a `transaction()` that simply invokes its callback with itself (no real rollback semantics needed — these tests assert on end states, not atomicity). */
class FakeDataSource {
  slaInstance = new FakeRepo<SlaInstance>();
  slaPause = new FakeRepo<SlaPause>();
  slaEvent = new FakeRepo<SlaEvent>();
  ticket = new FakeRepo<Ticket>();

  getRepository(entity: { name: string }) {
    switch (entity.name) {
      case "SlaInstance":
        return this.slaInstance;
      case "SlaPause":
        return this.slaPause;
      case "SlaEvent":
        return this.slaEvent;
      case "Ticket":
        return this.ticket;
      default:
        throw new Error(`Unexpected entity in test: ${entity.name}`);
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async transaction(fn: (manager: any) => Promise<any>) {
    return fn(this);
  }
}

function makeInstance(overrides: Partial<SlaInstance> = {}): SlaInstance {
  return {
    id: "instance-1",
    ticket: { id: "ticket-1" } as Ticket,
    cycleNumber: 1,
    slaPolicyId: "policy-1",
    slaPolicyVersionId: "version-1",
    priorityIdAtCreation: "priority-1",
    responseTimeMinutes: 30,
    resolutionTimeMinutes: 240,
    responseState: "RUNNING",
    resolutionState: "RUNNING",
    responseDueAt: new Date("2026-06-01T10:30:00.000Z"),
    resolutionDueAt: new Date("2026-06-01T14:00:00.000Z"),
    respondedAt: null,
    resolvedAt: null,
    totalPausedMinutes: 0,
    isActive: true,
    createdAt: new Date("2026-06-01T10:00:00.000Z"),
    updatedAt: new Date("2026-06-01T10:00:00.000Z"),
    ...overrides,
  } as SlaInstance;
}

function makeTicket(overrides: Partial<Ticket> = {}): Ticket {
  return { id: "ticket-1", ticketNumber: "TCK-1", applicationId: "app-1", ticketTypeId: "tt-1", priorityId: "priority-1", severityId: "sev-1", ...overrides } as Ticket;
}

beforeEach(() => {
  jest.resetAllMocks();
  // The master-store `sla_instance_index` sync is best-effort and
  // exercised by the integration suite instead — here it's a harmless
  // no-op so `slaInstanceIndexService.patch()` doesn't throw for "row
  // missing" (logged, not thrown, but keeping the mock quiet is cleaner).
  mockedGetRepository.mockReturnValue({
    findOneBy: jest.fn().mockResolvedValue({ slaInstanceId: "instance-1" }),
    save: jest.fn().mockResolvedValue(undefined),
  });
});

describe("slaLifecycleService.pause / resume", () => {
  it("pauses a running instance, opens one SlaPause interval, and syncs the ticket's denormalized state", async () => {
    const ds = new FakeDataSource();
    const instance = makeInstance();
    ds.slaInstance.rows.push(instance);
    const ticket = makeTicket();

    await slaLifecycleService.pause(ds as never, ticket, "Status: Pending Customer", new Date("2026-06-01T11:00:00.000Z"));

    expect(instance.responseState).toBe("PAUSED");
    expect(instance.resolutionState).toBe("PAUSED");
    expect(ds.slaPause.rows).toHaveLength(1);
    expect(ds.slaPause.rows[0].resumedAt ?? null).toBeNull();
    expect(ds.slaEvent.rows).toHaveLength(1);
    expect(ds.slaEvent.rows[0]).toMatchObject({ eventType: "PAUSED", threshold: 1 });
    expect(ds.ticket.rows.find((t) => t.id === "ticket-1")).toMatchObject({ slaResponseState: "PAUSED", slaResolutionState: "PAUSED" });
  });

  it("does not open a second pause interval when the instance is already paused", async () => {
    const ds = new FakeDataSource();
    const instance = makeInstance({ responseState: "PAUSED", resolutionState: "PAUSED" });
    ds.slaInstance.rows.push(instance);
    ds.slaPause.rows.push({ id: "pause-1", slaInstance: instance, pausedAt: new Date("2026-06-01T11:00:00.000Z"), resumedAt: null, createdAt: new Date() } as SlaPause);

    await slaLifecycleService.pause(ds as never, makeTicket(), "Status: Pending Customer", new Date("2026-06-01T11:30:00.000Z"));

    expect(ds.slaPause.rows).toHaveLength(1);
  });

  it("resumes a paused instance, pushes both due dates out by the paused minutes, and closes the pause interval", async () => {
    const ds = new FakeDataSource();
    const instance = makeInstance({ responseState: "PAUSED", resolutionState: "PAUSED" });
    ds.slaInstance.rows.push(instance);
    ds.slaPause.rows.push({ id: "pause-1", slaInstance: instance, pausedAt: new Date("2026-06-01T11:00:00.000Z"), resumedAt: null, createdAt: new Date() } as SlaPause);

    await slaLifecycleService.resume(ds as never, makeTicket(), new Date("2026-06-01T11:20:00.000Z"));

    expect(instance.responseState).toBe("RUNNING");
    expect(instance.resolutionState).toBe("RUNNING");
    expect(instance.totalPausedMinutes).toBe(20);
    expect(instance.responseDueAt?.toISOString()).toBe("2026-06-01T10:50:00.000Z");
    expect(instance.resolutionDueAt?.toISOString()).toBe("2026-06-01T14:20:00.000Z");
    expect(ds.slaPause.rows[0].resumedAt).toEqual(new Date("2026-06-01T11:20:00.000Z"));
    expect(ds.slaEvent.rows[0]).toMatchObject({ eventType: "RESUMED", threshold: 1 });
  });

  it("is a no-op when there is no open pause interval to resume", async () => {
    const ds = new FakeDataSource();
    const instance = makeInstance();
    ds.slaInstance.rows.push(instance);

    await slaLifecycleService.resume(ds as never, makeTicket());

    expect(instance.responseState).toBe("RUNNING");
    expect(ds.slaEvent.rows).toHaveLength(0);
  });

  it("gives each pause/resume cycle its own event threshold so a second cycle doesn't collide with the first", async () => {
    const ds = new FakeDataSource();
    const instance = makeInstance();
    ds.slaInstance.rows.push(instance);
    const ticket = makeTicket();

    await slaLifecycleService.pause(ds as never, ticket, "Pending Customer", new Date("2026-06-01T10:10:00.000Z"));
    await slaLifecycleService.resume(ds as never, ticket, new Date("2026-06-01T10:20:00.000Z"));
    await slaLifecycleService.pause(ds as never, ticket, "Pending Customer", new Date("2026-06-01T10:30:00.000Z"));
    await slaLifecycleService.resume(ds as never, ticket, new Date("2026-06-01T10:40:00.000Z"));

    const pausedEvents = ds.slaEvent.rows.filter((e) => e.eventType === "PAUSED");
    const resumedEvents = ds.slaEvent.rows.filter((e) => e.eventType === "RESUMED");
    expect(pausedEvents.map((e) => e.threshold).sort()).toEqual([1, 2]);
    expect(resumedEvents.map((e) => e.threshold).sort()).toEqual([1, 2]);
    expect(instance.totalPausedMinutes).toBe(20);
  });
});

describe("slaLifecycleService.completeResponse", () => {
  it("marks the response dimension complete and stamps respondedAt", async () => {
    const ds = new FakeDataSource();
    const instance = makeInstance();
    ds.slaInstance.rows.push(instance);
    const at = new Date("2026-06-01T10:15:00.000Z");

    await slaLifecycleService.completeResponse(ds as never, makeTicket(), at);

    expect(instance.responseState).toBe("COMPLETED");
    expect(instance.respondedAt).toEqual(at);
    // No SlaEvent for response completion — see the service's own doc
    // comment: SlaEventType has no response-specific COMPLETED variant.
    expect(ds.slaEvent.rows).toHaveLength(0);
  });

  it("is a no-op once the response dimension is already terminal (only the first qualifying comment has an effect)", async () => {
    const ds = new FakeDataSource();
    const firstRespondedAt = new Date("2026-06-01T10:15:00.000Z");
    const instance = makeInstance({ responseState: "COMPLETED", respondedAt: firstRespondedAt });
    ds.slaInstance.rows.push(instance);

    await slaLifecycleService.completeResponse(ds as never, makeTicket(), new Date("2026-06-01T10:45:00.000Z"));

    expect(instance.respondedAt).toEqual(firstRespondedAt);
  });
});

describe("slaLifecycleService.completeResolution", () => {
  it("completes the resolution dimension, deactivates the instance, and cancels a response that was not yet due", async () => {
    const ds = new FakeDataSource();
    const instance = makeInstance({ responseState: "RUNNING", responseDueAt: new Date("2026-06-01T15:00:00.000Z") });
    ds.slaInstance.rows.push(instance);
    const at = new Date("2026-06-01T13:00:00.000Z");

    await slaLifecycleService.completeResolution(ds as never, makeTicket(), at);

    expect(instance.resolutionState).toBe("COMPLETED");
    expect(instance.responseState).toBe("CANCELLED");
    expect(instance.resolvedAt).toEqual(at);
    expect(instance.isActive).toBe(false);
    expect(ds.slaEvent.rows).toHaveLength(1);
    expect(ds.slaEvent.rows[0]).toMatchObject({ eventType: "COMPLETED", threshold: 0 });
  });

  it("marks an unanswered response that is past due as breached, even if the worker has not run", async () => {
    const ds = new FakeDataSource();
    const instance = makeInstance({ responseState: "RUNNING" });
    ds.slaInstance.rows.push(instance);

    await slaLifecycleService.completeResolution(ds as never, makeTicket(), new Date("2026-06-01T13:00:00.000Z"));

    expect(instance.responseState).toBe("BREACHED");
    expect(instance.responseBreachedAt).toEqual(instance.responseDueAt);
  });

  it("preserves an already-completed response dimension rather than overwriting it", async () => {
    const ds = new FakeDataSource();
    const respondedAt = new Date("2026-06-01T10:10:00.000Z");
    const instance = makeInstance({ responseState: "COMPLETED", respondedAt });
    ds.slaInstance.rows.push(instance);

    await slaLifecycleService.completeResolution(ds as never, makeTicket(), new Date("2026-06-01T13:00:00.000Z"));

    expect(instance.responseState).toBe("COMPLETED");
    expect(instance.respondedAt).toEqual(respondedAt);
  });

  it("is idempotent — calling it twice writes exactly one COMPLETED event", async () => {
    const ds = new FakeDataSource();
    const instance = makeInstance();
    ds.slaInstance.rows.push(instance);

    await slaLifecycleService.completeResolution(ds as never, makeTicket(), new Date("2026-06-01T13:00:00.000Z"));
    await slaLifecycleService.completeResolution(ds as never, makeTicket(), new Date("2026-06-01T13:05:00.000Z"));

    expect(ds.slaEvent.rows.filter((e) => e.eventType === "COMPLETED")).toHaveLength(1);
  });

  // Regression test — found via live smoke testing: a ticket that the SLA
  // worker had already flagged BREACHED (its resolution due date passed
  // before anyone got to it) still needs its cycle closed out once it
  // actually gets resolved. The very first version of this method guarded
  // on `resolutionState` being non-terminal and treated BREACHED as
  // "nothing to do," which left `isActive: true` forever — the instance
  // never left the SLA worker's active-instance query, and `resolvedAt`
  // never got stamped, even though the ticket was, in fact, resolved.
  it("closes the cycle out for a resolution the worker already marked BREACHED, without erasing the breach", async () => {
    const ds = new FakeDataSource();
    const instance = makeInstance({ resolutionState: "BREACHED", responseState: "COMPLETED" });
    ds.slaInstance.rows.push(instance);
    const at = new Date("2026-06-01T14:00:00.000Z");

    await slaLifecycleService.completeResolution(ds as never, makeTicket(), at);

    expect(instance.resolutionState).toBe("BREACHED"); // the breach itself is historically accurate — never overwritten
    expect(instance.isActive).toBe(false); // but the cycle still closes
    expect(instance.resolvedAt).toEqual(at);
    expect(ds.slaEvent.rows).toEqual([expect.objectContaining({ eventType: "COMPLETED", threshold: 0 })]);
  });

  it("is a no-op once the cycle is already closed, regardless of which terminal resolutionState it closed with", async () => {
    const ds = new FakeDataSource();
    const instance = makeInstance({ resolutionState: "BREACHED", isActive: false, resolvedAt: null });
    ds.slaInstance.rows.push(instance);

    await slaLifecycleService.completeResolution(ds as never, makeTicket(), new Date("2026-06-01T15:00:00.000Z"));

    expect(instance.resolvedAt).toBeNull();
  });
});

// Exercises the `IsNull()` branch of the test harness's own `matches()`
// helper directly, since every other test above only reaches it indirectly.
describe("test harness sanity", () => {
  it("matches() treats IsNull() as \"field is null or undefined\"", () => {
    expect(matches({ resumedAt: null }, { resumedAt: IsNull() })).toBe(true);
    expect(matches({ resumedAt: new Date() }, { resumedAt: IsNull() })).toBe(false);
  });
});
