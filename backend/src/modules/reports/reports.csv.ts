import { toCsv } from "../../utils/csv";
import {
  AgingReportDto,
  ApplicationReportDto,
  CustomerReportDto,
  EngineerReportDto,
  PriorityReportDto,
  ReportKey,
  SeverityReportDto,
  TicketSummaryReportDto,
} from "./reports.types";

const BREAKDOWN_HEADERS = ["Total", "Open", "In Progress", "Resolved", "Closed", "Reopened"];

/** PRD §31's CSV export requirement, one mapping per report shape — kept separate from `reports.service.ts` so the "what a report computes" and "how it's flattened to rows" concerns don't get tangled into one file. */
export function reportToCsv(key: ReportKey, dto: unknown): string {
  switch (key) {
    case "ticket-summary": {
      const d = dto as TicketSummaryReportDto;
      return toCsv(
        ["Status", "Count"],
        d.rows.map((r) => [r.statusName, r.count]),
      );
    }
    case "customer": {
      const d = dto as CustomerReportDto;
      return toCsv(
        ["Customer", ...BREAKDOWN_HEADERS],
        d.rows.map((r) => [r.customerName, r.total, r.open, r.inProgress, r.resolved, r.closed, r.reopened]),
      );
    }
    case "application": {
      const d = dto as ApplicationReportDto;
      return toCsv(
        ["Application", ...BREAKDOWN_HEADERS],
        d.rows.map((r) => [r.applicationName, r.total, r.open, r.inProgress, r.resolved, r.closed, r.reopened]),
      );
    }
    case "priority": {
      const d = dto as PriorityReportDto;
      return toCsv(
        ["Priority", ...BREAKDOWN_HEADERS],
        d.rows.map((r) => [r.priorityName, r.total, r.open, r.inProgress, r.resolved, r.closed, r.reopened]),
      );
    }
    case "severity": {
      const d = dto as SeverityReportDto;
      return toCsv(
        ["Severity", ...BREAKDOWN_HEADERS],
        d.rows.map((r) => [r.severityName, r.total, r.open, r.inProgress, r.resolved, r.closed, r.reopened]),
      );
    }
    case "engineer": {
      const d = dto as EngineerReportDto;
      return toCsv(
        ["Engineer", ...BREAKDOWN_HEADERS],
        d.rows.map((r) => [r.assigneeName, r.total, r.open, r.inProgress, r.resolved, r.closed, r.reopened]),
      );
    }
    case "aging": {
      const d = dto as AgingReportDto;
      return toCsv(
        ["Ticket Number", "Customer", "Application", "Priority", "Severity", "Status", "Assignee", "Created", "Age (days)"],
        d.rows.map((r) => [
          r.ticketNumber,
          r.customerName,
          r.applicationName,
          r.priorityCode,
          r.severityCode,
          r.statusCode,
          r.assigneeName ?? "Unassigned",
          r.createdAt,
          r.ageDays,
        ]),
      );
    }
  }
}
