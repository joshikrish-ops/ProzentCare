/**
 * Sprint 10 unit coverage for reports.service.ts's pure aggregation logic
 * (development plan §1.9: "no raw SQL aggregate queries" — the aggregation
 * happens in this application code, which is exactly what makes it cheap
 * to unit test without a database). The repository and the two reference
 * repositories it reads (Priority/Severity/Status) are mocked so this
 * suite runs with no DB connection at all, unlike test/integration/*.
 */
import { reportsService } from "../../src/modules/reports/reports.service";
import { reportsRepository } from "../../src/modules/reports/reports.repository";
import { AppDataSource } from "../../src/database/data-source";
import { SupportTicketIndex } from "../../src/entities/master/SupportTicketIndex";

jest.mock("../../src/modules/reports/reports.repository");
jest.mock("../../src/database/data-source");

const mockedFetchIndexRows = reportsRepository.fetchIndexRows as jest.Mock;
const mockedGetRepository = AppDataSource.getRepository as jest.Mock;

const STATUSES = [
  { code: "OPEN", name: "Open", isInitial: false, isResolved: false, isClosed: false },
  { code: "IN_PROGRESS", name: "In Progress", isInitial: false, isResolved: false, isClosed: false },
  { code: "RESOLVED", name: "Resolved", isInitial: false, isResolved: true, isClosed: false },
  { code: "CLOSED", name: "Closed", isInitial: false, isResolved: true, isClosed: true },
  { code: "REOPENED", name: "Reopened", isInitial: false, isResolved: false, isClosed: false },
];

function row(overrides: Partial<SupportTicketIndex>): SupportTicketIndex {
  return {
    ticketId: "t1",
    ticketNumber: "PC-000001",
    customerId: "cust-1",
    customerName: "Acme",
    applicationId: "app-1",
    applicationName: "Prozent",
    priorityId: "pr-1",
    priorityCode: "P1",
    severityId: "sv-1",
    severityCode: "S1",
    assigneeId: null,
    assigneeName: null,
    statusCode: "OPEN",
    createdAt: new Date(),
    ...overrides,
  } as SupportTicketIndex;
}

beforeEach(() => {
  jest.resetAllMocks();
  // Every report calls loadStatusFlags(), which reads Status via
  // AppDataSource.getRepository(Status).find() — stub that generically so
  // each report's own extra getRepository() call (Priority/Severity) can
  // layer its own resolved value on top per-test.
  mockedGetRepository.mockReturnValue({ find: jest.fn().mockResolvedValue(STATUSES) });
});

describe("reportsService.ticketSummary", () => {
  it("buckets totals by status flags and counts each status code once", async () => {
    mockedFetchIndexRows.mockResolvedValue([
      row({ statusCode: "OPEN" }),
      row({ statusCode: "OPEN" }),
      row({ statusCode: "IN_PROGRESS" }),
      row({ statusCode: "RESOLVED" }),
      row({ statusCode: "CLOSED" }),
      row({ statusCode: "REOPENED" }),
    ]);

    const result = await reportsService.ticketSummary({});

    // addToBreakdown's open/inProgress/reopened counters are not mutually
    // exclusive: "open" means "not resolved and not closed" (2 plain OPEN
    // rows + the IN_PROGRESS row + the REOPENED row all qualify), while
    // inProgress/reopened are additional, overlapping tallies of the same
    // rows for their own dedicated KPI cards — the same convention Sprint
    // 7's dashboards established for this exact breakdown shape.
    expect(result.totals).toEqual({ total: 6, open: 4, inProgress: 1, resolved: 1, closed: 1, reopened: 1 });
    // OPEN appears twice among the per-status rows, everything else once —
    // sorted by count descending.
    expect(result.rows[0]).toEqual({ statusCode: "OPEN", statusName: "Open", count: 2 });
    expect(result.rows).toHaveLength(5);
  });

  it("returns all-zero totals for an empty result set rather than throwing", async () => {
    mockedFetchIndexRows.mockResolvedValue([]);
    const result = await reportsService.ticketSummary({});
    expect(result.totals).toEqual({ total: 0, open: 0, inProgress: 0, resolved: 0, closed: 0, reopened: 0 });
    expect(result.rows).toEqual([]);
  });
});

describe("reportsService.customer", () => {
  it("groups rows by customer and sorts groups by total descending", async () => {
    mockedFetchIndexRows.mockResolvedValue([
      row({ customerId: "c1", customerName: "Small Co", statusCode: "OPEN" }),
      row({ customerId: "c2", customerName: "Big Co", statusCode: "OPEN" }),
      row({ customerId: "c2", customerName: "Big Co", statusCode: "CLOSED" }),
    ]);

    const result = await reportsService.customer({});

    expect(result.rows[0]).toMatchObject({ customerId: "c2", customerName: "Big Co", total: 2, closed: 1, open: 1 });
    expect(result.rows[1]).toMatchObject({ customerId: "c1", customerName: "Small Co", total: 1 });
  });
});

describe("reportsService.engineer", () => {
  it("groups unassigned tickets into an explicit 'Unassigned' bucket rather than dropping them", async () => {
    mockedFetchIndexRows.mockResolvedValue([
      row({ assigneeId: null, assigneeName: null, statusCode: "OPEN" }),
      row({ assigneeId: "u1", assigneeName: "Alex Engineer", statusCode: "OPEN" }),
      row({ assigneeId: "u1", assigneeName: "Alex Engineer", statusCode: "OPEN" }),
    ]);

    const result = await reportsService.engineer({});

    const alex = result.rows.find((r) => r.assigneeId === "u1");
    const unassigned = result.rows.find((r) => r.assigneeId === null);
    expect(alex).toMatchObject({ assigneeName: "Alex Engineer", total: 2 });
    expect(unassigned).toMatchObject({ assigneeName: "Unassigned", total: 1 });
  });
});

describe("reportsService.priority / severity", () => {
  it("resolves priority names from the Priority repository, falling back to the index's own code if a priority was since deleted", async () => {
    mockedFetchIndexRows.mockResolvedValue([row({ priorityId: "pr-1", priorityCode: "P1" }), row({ priorityId: "pr-orphan", priorityCode: "P9" })]);
    mockedGetRepository.mockImplementation((entity: unknown) => {
      if ((entity as { name?: string }).name === "Status" || entity === undefined) {
        return { find: jest.fn().mockResolvedValue(STATUSES) };
      }
      return { find: jest.fn().mockResolvedValue([{ id: "pr-1", name: "Critical" }]) };
    });

    const result = await reportsService.priority({});

    const known = result.rows.find((r) => r.priorityId === "pr-1");
    const orphan = result.rows.find((r) => r.priorityId === "pr-orphan");
    expect(known?.priorityName).toBe("Critical");
    // Falls back to the denormalized code rather than throwing or showing "undefined".
    expect(orphan?.priorityName).toBe("P9");
  });
});

describe("reportsService.aging", () => {
  it("includes only open (not resolved/closed) tickets, oldest first", async () => {
    const now = Date.now();
    const tenDaysAgo = new Date(now - 10 * 24 * 60 * 60 * 1000);
    const oneDayAgo = new Date(now - 1 * 24 * 60 * 60 * 1000);
    mockedFetchIndexRows.mockResolvedValue([
      row({ ticketId: "old", statusCode: "OPEN", createdAt: tenDaysAgo }),
      row({ ticketId: "new", statusCode: "IN_PROGRESS", createdAt: oneDayAgo }),
      row({ ticketId: "done", statusCode: "CLOSED", createdAt: tenDaysAgo }),
    ]);

    const result = await reportsService.aging({});

    expect(result.rows.map((r) => r.ticketId)).toEqual(["old", "new"]);
    expect(result.rows[0].ageDays).toBeGreaterThanOrEqual(9);
  });
});
