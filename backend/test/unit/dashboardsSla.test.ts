/**
 * Sprint 26 (Dashboards) unit coverage for `dashboards.service.ts`'s
 * `computeSlaKpis()` — the one piece of this sprint's dashboard math with
 * real branching (compliance-rate division, the null-vs-zero distinction,
 * per-instance vs. per-dimension breach counting, the at-risk lead-time
 * check), consistent with this project's "pure logic with real branching
 * gets a dedicated test file" precedent (businessHoursCalculator,
 * slaPolicyResolver, escalationRuleResolver) — a plain reduction with no
 * branching (the trend-bucketing helpers, which just call the already-tested
 * `bucketByDay`) does not. Pure function, no DB — no mocks needed.
 */
import { computeSlaKpis } from "../../src/modules/dashboards/dashboards.service";
import { SlaDashboardRow } from "../../src/modules/dashboards/dashboards.repository";
import { SlaState } from "../../src/entities/master/SlaInstanceIndex";

function row(overrides: Partial<SlaDashboardRow>): SlaDashboardRow {
  return {
    responseState: "RUNNING" as SlaState,
    resolutionState: "RUNNING" as SlaState,
    responseDueAt: null,
    resolutionDueAt: null,
    updatedAt: new Date("2026-09-01T00:00:00Z"),
    ...overrides,
  };
}

describe("dashboardsService.computeSlaKpis", () => {
  it("returns null compliance percents and zero counts for an empty row set", () => {
    const result = computeSlaKpis([]);
    expect(result).toMatchObject({ responseCompliancePercent: null, resolutionCompliancePercent: null, breached: 0, atRisk: 0, completed: 0, averageResponseMinutes: null });
  });

  it("returns null (not 0%) compliance for a dimension with no terminal-state rows yet", () => {
    const rows = [row({ responseState: "RUNNING", resolutionState: "PAUSED" }), row({ responseState: "NOT_STARTED", resolutionState: "RUNNING" })];
    const result = computeSlaKpis(rows);
    expect(result.responseCompliancePercent).toBeNull();
    expect(result.resolutionCompliancePercent).toBeNull();
    expect(result.breached).toBe(0);
  });

  it("computes compliance percent as COMPLETED / (COMPLETED + BREACHED), excluding non-terminal rows from the denominator", () => {
    const rows = [
      row({ responseState: "COMPLETED" }),
      row({ responseState: "COMPLETED" }),
      row({ responseState: "COMPLETED" }),
      row({ responseState: "BREACHED" }),
      row({ responseState: "RUNNING" }), // non-terminal — excluded from the denominator entirely
    ];
    const result = computeSlaKpis(rows);
    expect(result.responseCompliancePercent).toBe(75); // 3 / (3+1) = 75%
  });

  it("counts an instance breached on both dimensions once, not twice", () => {
    const rows = [row({ responseState: "BREACHED", resolutionState: "BREACHED" }), row({ responseState: "COMPLETED", resolutionState: "COMPLETED" })];
    const result = computeSlaKpis(rows);
    expect(result.breached).toBe(1); // one instance, even though both its dimensions breached
    expect(result.responseCompliancePercent).toBe(50); // 1 completed / (1 completed + 1 breached), from the second row
    expect(result.resolutionCompliancePercent).toBe(50);
  });

  it("flags a RUNNING dimension due within the at-risk lead window, and not one further out or already breached", () => {
    const now = new Date("2026-09-01T12:00:00Z");
    const rows = [
      row({ responseState: "RUNNING", responseDueAt: new Date("2026-09-01T12:30:00Z") }), // 30 min out — at risk
      row({ responseState: "RUNNING", responseDueAt: new Date("2026-09-02T12:00:00Z") }), // 24h out — not at risk
      row({ responseState: "BREACHED", responseDueAt: new Date("2026-09-01T12:05:00Z") }), // already breached, not "at risk"
      row({ resolutionState: "RUNNING", resolutionDueAt: new Date("2026-09-01T12:45:00Z") }), // 45 min out — at risk
    ];
    const result = computeSlaKpis(rows, now);
    expect(result.atRisk).toBe(2);
  });

  it("does not flag a RUNNING dimension with no due date as at risk", () => {
    const rows = [row({ responseState: "RUNNING", responseDueAt: null })];
    expect(computeSlaKpis(rows).atRisk).toBe(0);
  });
});
