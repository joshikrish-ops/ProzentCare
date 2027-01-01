/**
 * Sprint 21 unit coverage for `slaPolicyResolver.ts`'s pure
 * matching/ranking/fallthrough logic — same "mock the repositories, no DB
 * connection at all" shape as `reportsService.test.ts` (Sprint 10), since
 * this resolver's interesting behavior (specificity scoring, priority-rule
 * fallthrough, 24x7 vs business_hours math) is application code, not
 * anything a DB round-trip would exercise differently.
 */
import { slaPolicyResolver } from "../../src/modules/sla/slaPolicyResolver";
import { AppDataSource } from "../../src/database/data-source";
import { slaPoliciesRepository } from "../../src/modules/sla/sla-policies.repository";
import { businessCalendarsRepository } from "../../src/modules/business-calendars/business-calendars.repository";

jest.mock("../../src/database/data-source");
jest.mock("../../src/modules/sla/sla-policies.repository");
jest.mock("../../src/modules/business-calendars/business-calendars.repository");

const mockedGetRepository = AppDataSource.getRepository as jest.Mock;
const mockedFindCurrentVersion = slaPoliciesRepository.findCurrentVersion as jest.Mock;
const mockedFindDefault = businessCalendarsRepository.findDefault as jest.Mock;
const mockedFindById = businessCalendarsRepository.findById as jest.Mock;
const mockedHoursForCalendar = businessCalendarsRepository.hoursForCalendar as jest.Mock;
const mockedHolidaysForCalendar = businessCalendarsRepository.holidaysForCalendar as jest.Mock;

const SCOPE = {
  customerId: "cust-1",
  applicationId: "app-1",
  ticketTypeId: "tt-1",
  severityId: "sev-1",
  priorityId: "pri-1",
};

function policy(overrides: Record<string, unknown>) {
  return {
    id: "policy-1",
    customer: null,
    application: null,
    ticketType: null,
    severity: null,
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    ...overrides,
  };
}

function version(overrides: Record<string, unknown>) {
  return {
    id: "version-1",
    calculationMode: "24x7",
    businessCalendar: null,
    isCurrent: true,
    ...overrides,
  };
}

function rule(overrides: Record<string, unknown>) {
  return {
    id: "rule-1",
    responseTimeMinutes: 30,
    resolutionTimeMinutes: 240,
    ...overrides,
  };
}

/** `AppDataSource.getRepository` is called for both `SlaPolicy.find()` and `SlaPolicyRule.findOne()` — differentiate by the entity class name, same as `mockedGetRepository` callers elsewhere would need to. */
function mockRepositories(policies: unknown[], ruleByVersionAndPriority: (versionId: string, priorityId: string) => unknown | null) {
  mockedGetRepository.mockImplementation((entity: { name: string }) => {
    if (entity.name === "SlaPolicy") {
      return { find: jest.fn().mockResolvedValue(policies) };
    }
    if (entity.name === "SlaPolicyRule") {
      return {
        findOne: jest.fn().mockImplementation(({ where }: { where: { slaPolicyVersion: { id: string }; priority: { id: string } } }) =>
          Promise.resolve(ruleByVersionAndPriority(where.slaPolicyVersion.id, where.priority.id)),
        ),
      };
    }
    throw new Error(`Unexpected entity in test: ${entity.name}`);
  });
}

beforeEach(() => {
  jest.resetAllMocks();
});

describe("slaPolicyResolver.resolve", () => {
  it("returns null when no active policy matches the ticket's scope", async () => {
    mockRepositories([policy({ customer: { id: "some-other-customer" } })], () => null);

    const result = await slaPolicyResolver.resolve(SCOPE, new Date());
    expect(result).toBeNull();
  });

  it("picks the more specific (customer-scoped) policy over a platform-wide one", async () => {
    const globalPolicy = policy({ id: "global", createdAt: new Date("2026-01-01T00:00:00Z") });
    const customerPolicy = policy({ id: "customer-scoped", customer: { id: "cust-1" }, createdAt: new Date("2025-01-01T00:00:00Z") });
    mockRepositories([globalPolicy, customerPolicy], () => null);

    mockedFindCurrentVersion.mockImplementation((policyId: string) =>
      Promise.resolve(version({ id: `${policyId}-version` })),
    );

    // Only the customer-scoped policy's version has a rule for this priority.
    mockRepositories([globalPolicy, customerPolicy], (versionId) =>
      versionId === "customer-scoped-version" ? rule({}) : null,
    );

    const result = await slaPolicyResolver.resolve(SCOPE, new Date("2026-06-01T00:00:00Z"));
    expect(result?.slaPolicyId).toBe("customer-scoped");
  });

  it("falls through to the next-best-matching policy when the top match's current version has no rule for this priority", async () => {
    const specificPolicy = policy({ id: "specific", customer: { id: "cust-1" }, application: { id: "app-1" } }); // score 12
    const broaderPolicy = policy({ id: "broader", customer: { id: "cust-1" } }); // score 8
    mockRepositories([specificPolicy, broaderPolicy], () => null);
    mockedFindCurrentVersion.mockImplementation((policyId: string) => Promise.resolve(version({ id: `${policyId}-version` })));
    mockRepositories([specificPolicy, broaderPolicy], (versionId) =>
      versionId === "broader-version" ? rule({ responseTimeMinutes: 15, resolutionTimeMinutes: 120 }) : null,
    );

    const result = await slaPolicyResolver.resolve(SCOPE, new Date("2026-06-01T00:00:00Z"));
    expect(result?.slaPolicyId).toBe("broader");
    expect(result?.responseTimeMinutes).toBe(15);
  });

  it("computes 24x7 due dates as raw minute addition", async () => {
    mockRepositories([policy({})], () => rule({ responseTimeMinutes: 30, resolutionTimeMinutes: 480 }));
    mockedFindCurrentVersion.mockResolvedValue(version({ calculationMode: "24x7" }));

    const start = new Date("2026-06-01T10:00:00.000Z");
    const result = await slaPolicyResolver.resolve(SCOPE, start);

    expect(result?.responseDueAt.toISOString()).toBe("2026-06-01T10:30:00.000Z");
    expect(result?.resolutionDueAt.toISOString()).toBe("2026-06-01T18:00:00.000Z");
  });

  it("uses the version's own business calendar (not the system default) when one is set", async () => {
    mockRepositories([policy({})], () => rule({ responseTimeMinutes: 60, resolutionTimeMinutes: 60 }));
    mockedFindCurrentVersion.mockResolvedValue(version({ calculationMode: "business_hours", businessCalendar: { id: "cal-explicit" } }));
    mockedFindById.mockResolvedValue({ id: "cal-explicit", timezone: "UTC" });
    mockedHoursForCalendar.mockResolvedValue(
      [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
        dayOfWeek,
        isWorkingDay: dayOfWeek >= 1 && dayOfWeek <= 5,
        startTime: "09:00",
        endTime: "17:00",
      })),
    );
    mockedHolidaysForCalendar.mockResolvedValue([]);

    // Monday 10:00 UTC + 60 business minutes -> 11:00 UTC the same day.
    const start = new Date("2026-06-01T10:00:00.000Z");
    const result = await slaPolicyResolver.resolve(SCOPE, start);

    expect(mockedFindById).toHaveBeenCalledWith("cal-explicit");
    expect(mockedFindDefault).not.toHaveBeenCalled();
    expect(result?.responseDueAt.toISOString()).toBe("2026-06-01T11:00:00.000Z");
  });

  it("falls back to the system default calendar when the version has none", async () => {
    mockRepositories([policy({})], () => rule({ responseTimeMinutes: 30, resolutionTimeMinutes: 30 }));
    mockedFindCurrentVersion.mockResolvedValue(version({ calculationMode: "business_hours", businessCalendar: null }));
    mockedFindDefault.mockResolvedValue({ id: "cal-default" });
    mockedFindById.mockResolvedValue({ id: "cal-default", timezone: "UTC" });
    mockedHoursForCalendar.mockResolvedValue(
      [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
        dayOfWeek,
        isWorkingDay: dayOfWeek >= 1 && dayOfWeek <= 5,
        startTime: "09:00",
        endTime: "17:00",
      })),
    );
    mockedHolidaysForCalendar.mockResolvedValue([]);

    const start = new Date("2026-06-01T10:00:00.000Z");
    const result = await slaPolicyResolver.resolve(SCOPE, start);

    expect(mockedFindDefault).toHaveBeenCalled();
    expect(mockedFindById).toHaveBeenCalledWith("cal-default");
    expect(result).not.toBeNull();
  });
});
