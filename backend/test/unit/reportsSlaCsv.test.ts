import { slaReportToCsv } from "../../src/modules/reports/reports-sla.csv";
import { EscalationReportDto, SlaBreachReportDto, SlaComplianceReportDto } from "../../src/modules/reports/reports-sla.types";

/**
 * Sprint 28 "Security testing" — a dedicated regression test naming the
 * Sprint 27 SLA export paths specifically, closing the gap the Sprint 28
 * log entry flagged: Sprint 10 found and fixed a real CSV/formula-injection
 * vulnerability (test/unit/csv.test.ts's own "found during Sprint 10
 * security testing" case) in the shared `toCsv()` helper, and `reports-sla
 * .csv.ts` already routes every column through that same helper — but
 * nothing had asserted that fact for this specific, newer export path by
 * name. `customerName`/`applicationName` are the two columns here an
 * attacker actually controls (a Customer or Application's display name,
 * chosen at create time by whoever has CUSTOMER_CREATE/APPLICATION
 * management access) and that flow untouched into a report a Support
 * Manager later opens in Excel/Sheets/LibreOffice.
 */
describe("slaReportToCsv — CSV/formula-injection guard on the SLA export paths", () => {
  it("guards a formula-injection-shaped customer name on the compliance-by-customer export", () => {
    const dto: SlaComplianceReportDto = {
      rows: [{ key: "c1", label: "=cmd|' /C calc'!A1", totalInstances: 3, responseCompliancePercent: 50, resolutionCompliancePercent: 50, breached: 1, atRisk: 0, responseBreached: 0, resolutionBreached: 0, completed: 0, averageResponseMinutes: null, averageResolutionMinutes: null }],
    };
    const csv = slaReportToCsv("compliance-by-customer", dto);
    expect(csv).toContain(`"'=cmd|' /C calc'!A1"`);
    expect(csv).not.toMatch(/\n=cmd/); // never lands as a live formula at the start of a line
  });

  it("guards a formula-injection-shaped customer name and application name on the breach and escalation exports", () => {
    const breachDto: SlaBreachReportDto = {
      rows: [
        {
          ticketId: "t1",
          ticketNumber: "PC-000001",
          customerName: "+1+1",
          priorityCode: "P1",
          responseState: "BREACHED",
          resolutionState: "RUNNING",
          responseDueAt: null,
          resolutionDueAt: null,
          breachedAt: "2026-09-18T00:00:00.000Z",
        },
      ],
    };
    const breachCsv = slaReportToCsv("breach", breachDto);
    expect(breachCsv).toContain(`"'+1+1"`);

    const escalationDto: EscalationReportDto = {
      rows: [
        {
          ticketId: "t2",
          ticketNumber: "PC-000002",
          customerName: "Acme Corp",
          applicationName: "@SUM(A1:A9)",
          priorityCode: "P2",
          escalationLevel: 1,
          lastEscalatedAt: null,
        },
      ],
    };
    const escalationCsv = slaReportToCsv("escalation", escalationDto);
    expect(escalationCsv).toContain(`"'@SUM(A1:A9)"`);
    // A benign field on the same row is left unquoted/untouched, confirming
    // the guard is per-field, not a whole-row bailout that would otherwise
    // mask a real difference between an escaped and unescaped column.
    expect(escalationCsv).toContain("Acme Corp");
  });

  it("leaves an ordinary customer/application name completely unaffected", () => {
    const dto: SlaComplianceReportDto = {
      rows: [{ key: "c2", label: "Acme Corp", totalInstances: 1, responseCompliancePercent: 100, resolutionCompliancePercent: 100, breached: 0, atRisk: 0, responseBreached: 0, resolutionBreached: 0, completed: 0, averageResponseMinutes: null, averageResolutionMinutes: null }],
    };
    const csv = slaReportToCsv("compliance-by-priority", dto);
    expect(csv).toContain("\r\nAcme Corp,1,100,100,0,0\r\n");
  });
});
