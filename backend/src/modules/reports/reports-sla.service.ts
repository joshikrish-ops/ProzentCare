import { AppDataSource } from "../../database/data-source";
import { Priority } from "../../entities/master/Priority";
import { computeSlaKpis } from "../dashboards/dashboards.service";
import { SlaDashboardRow } from "../dashboards/dashboards.repository";
import { reportsSlaRepository, SlaReportSourceRow } from "./reports-sla.repository";
import { EscalationReportDto, SlaBreachReportDto, SlaComplianceReportDto, SlaComplianceReportRow, SlaReportFilter } from "./reports-sla.types";

function toSlaDashboardRow(r: SlaReportSourceRow): SlaDashboardRow {
  return {
    responseState: r.responseState,
    resolutionState: r.resolutionState,
    responseDueAt: r.responseDueAt,
    resolutionDueAt: r.resolutionDueAt,
    updatedAt: r.updatedAt,
  };
}

/**
 * Groups a filtered `SlaInstanceIndex` row set by an arbitrary key and
 * reduces each group through `computeSlaKpis()` — the exact same
 * compliance-rate formula (`COMPLETED / (COMPLETED + BREACHED)`, `null`
 * over `0` on an empty denominator) Sprint 26's dashboards already use,
 * imported unchanged rather than re-implemented, so a percentage always
 * means the same thing everywhere in this app. `atRisk` is computed too
 * (the shared function always returns all four `SlaDashboardKpis` fields)
 * even though a compliance report's own point is the completed/breached
 * split, not a live "at risk right now" snapshot — included for
 * completeness rather than stripped back out, since the CSV export is a
 * point-in-time artifact where "how many were at risk at export time" is
 * still a reasonable thing to have recorded.
 */
function groupByCompliance(rows: SlaReportSourceRow[], keyOf: (r: SlaReportSourceRow) => string, labelOf: (r: SlaReportSourceRow) => string): SlaComplianceReportRow[] {
  const groups = new Map<string, SlaReportSourceRow[]>();
  for (const row of rows) {
    const key = keyOf(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }
  return [...groups.entries()]
    .map(([key, groupRows]) => {
      const kpis = computeSlaKpis(groupRows.map(toSlaDashboardRow));
      return { key, label: labelOf(groupRows[0]), totalInstances: groupRows.length, ...kpis };
    })
    .sort((a, b) => b.totalInstances - a.totalInstances);
}

export const reportsSlaService = {
  /** `reports/sla/compliance-by-customer` — one row per customer with an SLA instance in the filtered window. */
  async complianceByCustomer(filter: SlaReportFilter): Promise<SlaComplianceReportDto> {
    const rows = await reportsSlaRepository.fetchSlaIndexRows(filter);
    return { rows: groupByCompliance(rows, (r) => r.customerId, (r) => r.customerName) };
  },

  /** `reports/sla/compliance-by-priority` — one row per priority. Priority *names* are resolved from the master `Priority` table (like `reports.service.ts`'s own Priority report) rather than trusting a possibly-stale denormalized name, since `SlaInstanceIndex` only carries `priorityCode`, not a display name. */
  async complianceByPriority(filter: SlaReportFilter): Promise<SlaComplianceReportDto> {
    const [rows, priorities] = await Promise.all([reportsSlaRepository.fetchSlaIndexRows(filter), AppDataSource.getRepository(Priority).find()]);
    const nameById = new Map(priorities.map((p) => [p.id, p.name]));
    return {
      rows: groupByCompliance(
        rows,
        (r) => r.priorityId,
        (r) => nameById.get(r.priorityId) ?? r.priorityCode,
      ),
    };
  },

  /** `reports/sla/breach` — row-level listing of every instance breached on either dimension, most-recently-breached first. */
  async breach(filter: SlaReportFilter): Promise<SlaBreachReportDto> {
    const rows = await reportsSlaRepository.fetchSlaIndexRows(filter);
    const breached = rows.filter((r) => r.responseState === "BREACHED" || r.resolutionState === "BREACHED");
    const rowsOut = breached
      .map((r) => ({
        ticketId: r.ticketId,
        ticketNumber: r.ticketNumber,
        customerName: r.customerName,
        priorityCode: r.priorityCode,
        responseState: r.responseState,
        resolutionState: r.resolutionState,
        responseDueAt: r.responseDueAt?.toISOString() ?? null,
        resolutionDueAt: r.resolutionDueAt?.toISOString() ?? null,
        breachedAt: r.updatedAt.toISOString(),
      }))
      .sort((a, b) => b.breachedAt.localeCompare(a.breachedAt));
    return { rows: rowsOut };
  },

  /** `reports/sla/escalation` — row-level listing of every escalated ticket, most-recently-escalated first. */
  async escalation(filter: SlaReportFilter): Promise<EscalationReportDto> {
    const rows = await reportsSlaRepository.fetchEscalatedIndexRows(filter);
    const rowsOut = rows
      .map((r) => ({
        ticketId: r.ticketId,
        ticketNumber: r.ticketNumber,
        customerName: r.customerName,
        applicationName: r.applicationName,
        priorityCode: r.priorityCode,
        escalationLevel: r.escalationLevel,
        lastEscalatedAt: r.lastEscalatedAt?.toISOString() ?? null,
      }))
      .sort((a, b) => (b.lastEscalatedAt ?? "").localeCompare(a.lastEscalatedAt ?? ""));
    return { rows: rowsOut };
  },
};
