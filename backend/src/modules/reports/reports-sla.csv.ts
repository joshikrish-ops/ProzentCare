import { toCsv } from "../../utils/csv";
import { EscalationReportDto, SlaBreachReportDto, SlaComplianceReportDto, SlaReportKey } from "./reports-sla.types";

/** Mirrors `reports.csv.ts`'s own shape/one-mapping-per-report-key convention, kept in its own file for the same reason `reports-sla.*` is its own module rather than folded into `reports.*` — the SLA report family has its own filter shape and its own source tables. */
export function slaReportToCsv(key: SlaReportKey, dto: unknown): string {
  switch (key) {
    case "compliance-by-customer": {
      const d = dto as SlaComplianceReportDto;
      return toCsv(
        ["Customer", "Total Instances", "Response Compliance %", "Resolution Compliance %", "Breached", "At Risk"],
        d.rows.map((r) => [r.label, r.totalInstances, r.responseCompliancePercent ?? "", r.resolutionCompliancePercent ?? "", r.breached, r.atRisk]),
      );
    }
    case "compliance-by-priority": {
      const d = dto as SlaComplianceReportDto;
      return toCsv(
        ["Priority", "Total Instances", "Response Compliance %", "Resolution Compliance %", "Breached", "At Risk"],
        d.rows.map((r) => [r.label, r.totalInstances, r.responseCompliancePercent ?? "", r.resolutionCompliancePercent ?? "", r.breached, r.atRisk]),
      );
    }
    case "breach": {
      const d = dto as SlaBreachReportDto;
      return toCsv(
        ["Ticket Number", "Customer", "Priority", "Response State", "Resolution State", "Response Due", "Resolution Due", "Breached At"],
        d.rows.map((r) => [
          r.ticketNumber,
          r.customerName,
          r.priorityCode,
          r.responseState,
          r.resolutionState,
          r.responseDueAt ?? "",
          r.resolutionDueAt ?? "",
          r.breachedAt,
        ]),
      );
    }
    case "escalation": {
      const d = dto as EscalationReportDto;
      return toCsv(
        ["Ticket Number", "Customer", "Application", "Priority", "Escalation Level", "Last Escalated At"],
        d.rows.map((r) => [r.ticketNumber, r.customerName, r.applicationName, r.priorityCode, r.escalationLevel, r.lastEscalatedAt ?? ""]),
      );
    }
  }
}
