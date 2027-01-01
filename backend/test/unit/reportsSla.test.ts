/**
 * Sprint 27 (Reports) unit coverage for reports-sla.service.ts's own real
 * branching logic: the compliance-by-group reduction (which reuses Sprint
 * 26's `computeSlaKpis()` unchanged — see dashboardsSla.test.ts for that
 * function's own dedicated coverage, not repeated here), the breach report's
 * "either dimension BREACHED" filter, and both row-level reports' descending
 * sort. Same mocking convention as reportsService.test.ts: the repository
 * and `AppDataSource` are mocked so this suite runs with no DB connection.
 */
import { reportsSlaService } from "../../src/modules/reports/reports-sla.service";
import { reportsSlaRepository, EscalationReportSourceRow, SlaReportSourceRow } from "../../src/modules/reports/reports-sla.repository";
import { AppDataSource } from "../../src/database/data-source";
import { SlaState } from "../../src/entities/master/SlaInstanceIndex";

jest.mock("../../src/modules/reports/reports-sla.repository");
jest.mock("../../src/database/data-source");

const mockedFetchSlaIndexRows = reportsSlaRepository.fetchSlaIndexRows as jest.Mock;
const mockedFetchEscalatedIndexRows = reportsSlaRepository.fetchEscalatedIndexRows as jest.Mock;
const mockedGetRepository = AppDataSource.getRepository as jest.Mock;

function slaRow(overrides: Partial<SlaReportSourceRow>): SlaReportSourceRow {
  return {
    ticketId: "t1",
    ticketNumber: "PC-000001",
    customerId: "cust-1",
    customerName: "Acme",
    priorityId: "pr-1",
    priorityCode: "P1",
    responseState: "RUNNING" as SlaState,
    resolutionState: "RUNNING" as SlaState,
    responseDueAt: null,
    resolutionDueAt: null,
    updatedAt: new Date("2026-09-01T00:00:00Z"),
    ...overrides,
  };
}

function escalationRow(overrides: Partial<EscalationReportSourceRow>): EscalationReportSourceRow {
  return {
    ticketId: "t1",
    ticketNumber: "PC-000001",
    customerName: "Acme",
    applicationName: "Prozent",
    priorityCode: "P1",
    escalationLevel: 1,
    lastEscalatedAt: new Date("2026-09-01T00:00:00Z"),
    ...overrides,
  };
}

beforeEach(() => {
  jest.resetAllMocks();
});

describe("reportsSlaService.complianceByCustomer", () => {
  it("groups rows by customer and reduces each group through the shared computeSlaKpis()", async () => {
    mockedFetchSlaIndexRows.mockResolvedValue([
      slaRow({ customerId: "c1", customerName: "Acme", responseState: "COMPLETED" }),
      slaRow({ customerId: "c1", customerName: "Acme", responseState: "BREACHED" }),
      slaRow({ customerId: "c2", customerName: "Globex", responseState: "COMPLETED" }),
    ]);

    const result = await reportsSlaService.complianceByCustomer({});

    const acme = result.rows.find((r) => r.key === "c1");
    const globex = result.rows.find((r) => r.key === "c2");
    // 1 completed / (1 completed + 1 breached) — the same formula
    // dashboardsSla.test.ts already covers directly; here the point is that
    // grouping-by-customer feeds it the right rows.
    expect(acme).toMatchObject({ label: "Acme", totalInstances: 2, responseCompliancePercent: 50 });
    expect(globex).toMatchObject({ label: "Globex", totalInstances: 1, responseCompliancePercent: 100 });
  });

  it("sorts groups by total instance count descending", async () => {
    mockedFetchSlaIndexRows.mockResolvedValue([
      slaRow({ customerId: "small", customerName: "Small Co" }),
      slaRow({ customerId: "big", customerName: "Big Co" }),
      slaRow({ customerId: "big", customerName: "Big Co" }),
    ]);

    const result = await reportsSlaService.complianceByCustomer({});

    expect(result.rows.map((r) => r.key)).toEqual(["big", "small"]);
  });

  it("returns an empty row set rather than throwing when no instances match the filter", async () => {
    mockedFetchSlaIndexRows.mockResolvedValue([]);
    const result = await reportsSlaService.complianceByCustomer({});
    expect(result.rows).toEqual([]);
  });
});

describe("reportsSlaService.complianceByPriority", () => {
  it("resolves priority names from the Priority repository, falling back to the index's own code if a priority was since deleted", async () => {
    mockedFetchSlaIndexRows.mockResolvedValue([slaRow({ priorityId: "pr-1", priorityCode: "P1" }), slaRow({ priorityId: "pr-orphan", priorityCode: "P9" })]);
    mockedGetRepository.mockReturnValue({ find: jest.fn().mockResolvedValue([{ id: "pr-1", name: "Critical" }]) });

    const result = await reportsSlaService.complianceByPriority({});

    const known = result.rows.find((r) => r.key === "pr-1");
    const orphan = result.rows.find((r) => r.key === "pr-orphan");
    expect(known?.label).toBe("Critical");
    // Falls back to the denormalized code rather than throwing or showing "undefined".
    expect(orphan?.label).toBe("P9");
  });
});

describe("reportsSlaService.breach", () => {
  it("includes only instances breached on either dimension, excluding rows still running or fully completed", async () => {
    mockedFetchSlaIndexRows.mockResolvedValue([
      slaRow({ ticketId: "response-breached", responseState: "BREACHED", resolutionState: "RUNNING" }),
      slaRow({ ticketId: "resolution-breached", responseState: "COMPLETED", resolutionState: "BREACHED" }),
      slaRow({ ticketId: "both-breached", responseState: "BREACHED", resolutionState: "BREACHED" }),
      slaRow({ ticketId: "clean", responseState: "COMPLETED", resolutionState: "COMPLETED" }),
      slaRow({ ticketId: "running", responseState: "RUNNING", resolutionState: "RUNNING" }),
    ]);

    const result = await reportsSlaService.breach({});

    expect(result.rows.map((r) => r.ticketId).sort()).toEqual(["both-breached", "resolution-breached", "response-breached"]);
  });

  it("sorts breached rows by breachedAt (updatedAt) descending, most recent first", async () => {
    mockedFetchSlaIndexRows.mockResolvedValue([
      slaRow({ ticketId: "older", responseState: "BREACHED", updatedAt: new Date("2026-09-01T00:00:00Z") }),
      slaRow({ ticketId: "newer", responseState: "BREACHED", updatedAt: new Date("2026-09-05T00:00:00Z") }),
    ]);

    const result = await reportsSlaService.breach({});

    expect(result.rows.map((r) => r.ticketId)).toEqual(["newer", "older"]);
  });

  it("shows both dimensions' own state on a row breached on both, rather than a single collapsed label", async () => {
    mockedFetchSlaIndexRows.mockResolvedValue([slaRow({ ticketId: "both", responseState: "BREACHED", resolutionState: "BREACHED" })]);

    const result = await reportsSlaService.breach({});

    expect(result.rows[0]).toMatchObject({ responseState: "BREACHED", resolutionState: "BREACHED" });
  });
});

describe("reportsSlaService.escalation", () => {
  it("shapes rows from the escalated index and sorts by lastEscalatedAt descending", async () => {
    mockedFetchEscalatedIndexRows.mockResolvedValue([
      escalationRow({ ticketId: "older", lastEscalatedAt: new Date("2026-09-01T00:00:00Z") }),
      escalationRow({ ticketId: "newer", lastEscalatedAt: new Date("2026-09-05T00:00:00Z") }),
    ]);

    const result = await reportsSlaService.escalation({});

    expect(result.rows.map((r) => r.ticketId)).toEqual(["newer", "older"]);
    expect(result.rows[0]).toMatchObject({ ticketNumber: "PC-000001", customerName: "Acme", applicationName: "Prozent" });
  });

  it("sorts a row with no lastEscalatedAt after any dated row rather than throwing", async () => {
    mockedFetchEscalatedIndexRows.mockResolvedValue([
      escalationRow({ ticketId: "no-date", lastEscalatedAt: null }),
      escalationRow({ ticketId: "dated", lastEscalatedAt: new Date("2026-09-01T00:00:00Z") }),
    ]);

    const result = await reportsSlaService.escalation({});

    expect(result.rows.map((r) => r.ticketId)).toEqual(["dated", "no-date"]);
  });
});
