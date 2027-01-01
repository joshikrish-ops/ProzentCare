import { AppDataSource } from "../../database/data-source";
import { Status } from "../../entities/master/Status";
import { Priority } from "../../entities/master/Priority";
import { Severity } from "../../entities/master/Severity";
import { SupportTicketIndex } from "../../entities/master/SupportTicketIndex";
import { reportsRepository } from "./reports.repository";
import {
  AgingReportDto,
  ApplicationReportDto,
  CustomerReportDto,
  EngineerReportDto,
  PriorityReportDto,
  ReportFilter,
  SeverityReportDto,
  StatusBreakdown,
  TicketSummaryReportDto,
} from "./reports.types";

interface StatusFlags {
  code: string;
  name: string;
  isInitial: boolean;
  isResolved: boolean;
  isClosed: boolean;
}

/**
 * Deliberately its own copy of `dashboards.service.ts`'s identically-shaped
 * `loadStatusFlags()`/status-bucketing logic, not an import from that
 * module: reports and dashboards are two independent readers of the same
 * `support_ticket_index` table with no reason to share runtime coupling —
 * duplicating ~15 lines of pure, unlikely-to-drift logic is simpler than
 * introducing a cross-module dependency for it. If the flag-bucketing rule
 * itself ever needs to change, both copies change together (same reasoning
 * `statuses.isInitial/isResolved/isClosed` being authoritative already
 * gives both modules a single source of *data* truth, even with two
 * copies of the code that reads it).
 */
async function loadStatusFlags(): Promise<{ byCode: Map<string, StatusFlags> }> {
  const statuses = await AppDataSource.getRepository(Status).find();
  const byCode = new Map<string, StatusFlags>();
  for (const s of statuses) {
    byCode.set(s.code, { code: s.code, name: s.name, isInitial: s.isInitial, isResolved: s.isResolved, isClosed: s.isClosed });
  }
  return { byCode };
}

function emptyBreakdown(): StatusBreakdown {
  return { total: 0, open: 0, inProgress: 0, resolved: 0, closed: 0, reopened: 0 };
}

function addToBreakdown(breakdown: StatusBreakdown, flags: StatusFlags | undefined): void {
  if (!flags) return;
  breakdown.total++;
  if (flags.isClosed) breakdown.closed++;
  else if (flags.isResolved) breakdown.resolved++;
  else breakdown.open++;
  if (flags.code === "IN_PROGRESS") breakdown.inProgress++;
  if (flags.code === "REOPENED") breakdown.reopened++;
}

/** Groups filtered index rows by an arbitrary key, producing one `StatusBreakdown` per group — the shared shape behind the Customer/Application/Priority/Severity/Engineer reports. */
function groupBy<T>(
  rows: SupportTicketIndex[],
  statusByCode: Map<string, StatusFlags>,
  keyOf: (row: SupportTicketIndex) => string,
  makeRow: (key: string, breakdown: StatusBreakdown, sample: SupportTicketIndex) => T,
): T[] {
  const groups = new Map<string, { breakdown: StatusBreakdown; sample: SupportTicketIndex }>();
  for (const row of rows) {
    const key = keyOf(row);
    if (!groups.has(key)) groups.set(key, { breakdown: emptyBreakdown(), sample: row });
    addToBreakdown(groups.get(key)!.breakdown, statusByCode.get(row.statusCode));
  }
  return [...groups.entries()]
    .map(([key, { breakdown, sample }]) => makeRow(key, breakdown, sample))
    .sort((a, b) => (b as unknown as StatusBreakdown).total - (a as unknown as StatusBreakdown).total);
}

export const reportsService = {
  /** PRD §31 "Ticket Summary" — Total/Open/In Progress/Resolved/Closed, plus a per-status breakdown table so the export isn't just five numbers. */
  async ticketSummary(filter: ReportFilter): Promise<TicketSummaryReportDto> {
    const [rows, { byCode }] = await Promise.all([reportsRepository.fetchIndexRows(filter), loadStatusFlags()]);
    const totals = emptyBreakdown();
    const perStatus = new Map<string, number>();
    for (const row of rows) {
      addToBreakdown(totals, byCode.get(row.statusCode));
      perStatus.set(row.statusCode, (perStatus.get(row.statusCode) ?? 0) + 1);
    }
    const rowsOut = [...perStatus.entries()]
      .map(([statusCode, count]) => ({ statusCode, statusName: byCode.get(statusCode)?.name ?? statusCode, count }))
      .sort((a, b) => b.count - a.count);
    return { totals, rows: rowsOut };
  },

  /** PRD §31 "Customer Report" — tickets by customer. */
  async customer(filter: ReportFilter): Promise<CustomerReportDto> {
    const [rows, { byCode }] = await Promise.all([reportsRepository.fetchIndexRows(filter), loadStatusFlags()]);
    const rowsOut = groupBy(
      rows,
      byCode,
      (r) => r.customerId,
      (customerId, breakdown, sample) => ({ customerId, customerName: sample.customerName, ...breakdown }),
    );
    return { rows: rowsOut };
  },

  /** PRD §31 "Application Report" — tickets by application. */
  async application(filter: ReportFilter): Promise<ApplicationReportDto> {
    const [rows, { byCode }] = await Promise.all([reportsRepository.fetchIndexRows(filter), loadStatusFlags()]);
    const rowsOut = groupBy(
      rows,
      byCode,
      (r) => r.applicationId,
      (applicationId, breakdown, sample) => ({ applicationId, applicationName: sample.applicationName, ...breakdown }),
    );
    return { rows: rowsOut };
  },

  /** PRD §31 "Priority Report" — tickets by priority. */
  async priority(filter: ReportFilter): Promise<PriorityReportDto> {
    const [rows, { byCode }, priorities] = await Promise.all([
      reportsRepository.fetchIndexRows(filter),
      loadStatusFlags(),
      AppDataSource.getRepository(Priority).find(),
    ]);
    const nameById = new Map(priorities.map((p) => [p.id, p.name]));
    const rowsOut = groupBy(
      rows,
      byCode,
      (r) => r.priorityId,
      (priorityId, breakdown, sample) => ({
        priorityId,
        priorityCode: sample.priorityCode,
        priorityName: nameById.get(priorityId) ?? sample.priorityCode,
        ...breakdown,
      }),
    );
    return { rows: rowsOut };
  },

  /** PRD §31 "Severity Report" — tickets by severity. */
  async severity(filter: ReportFilter): Promise<SeverityReportDto> {
    const [rows, { byCode }, severities] = await Promise.all([
      reportsRepository.fetchIndexRows(filter),
      loadStatusFlags(),
      AppDataSource.getRepository(Severity).find(),
    ]);
    const nameById = new Map(severities.map((s) => [s.id, s.name]));
    const rowsOut = groupBy(
      rows,
      byCode,
      (r) => r.severityId,
      (severityId, breakdown, sample) => ({
        severityId,
        severityCode: sample.severityCode,
        severityName: nameById.get(severityId) ?? sample.severityCode,
        ...breakdown,
      }),
    );
    return { rows: rowsOut };
  },

  /** PRD §31 "Engineer Report" — tickets assigned to engineers, plus an explicit "Unassigned" bucket (same convention as Sprint 7's Support Dashboard KPI). */
  async engineer(filter: ReportFilter): Promise<EngineerReportDto> {
    const [rows, { byCode }] = await Promise.all([reportsRepository.fetchIndexRows(filter), loadStatusFlags()]);
    const rowsOut = groupBy(
      rows,
      byCode,
      (r) => r.assigneeId ?? "__unassigned__",
      (key, breakdown, sample) => ({
        assigneeId: key === "__unassigned__" ? null : key,
        assigneeName: key === "__unassigned__" ? "Unassigned" : (sample.assigneeName ?? key),
        ...breakdown,
      }),
    );
    return { rows: rowsOut };
  },

  /** PRD §31 "Aging Report" — age of open tickets, oldest first (a row-level listing, distinct from Sprint 7's aging *chart*, which only buckets counts). */
  async aging(filter: ReportFilter): Promise<AgingReportDto> {
    const [rows, { byCode }] = await Promise.all([reportsRepository.fetchIndexRows(filter), loadStatusFlags()]);
    const now = Date.now();
    const openRows = rows.filter((r) => {
      const f = byCode.get(r.statusCode);
      return f && !f.isResolved && !f.isClosed;
    });
    const rowsOut = openRows
      .map((r) => ({
        ticketId: r.ticketId,
        ticketNumber: r.ticketNumber,
        customerName: r.customerName,
        applicationName: r.applicationName,
        priorityCode: r.priorityCode,
        severityCode: r.severityCode,
        statusCode: r.statusCode,
        assigneeName: r.assigneeName ?? null,
        createdAt: r.createdAt.toISOString(),
        ageDays: Math.floor((now - r.createdAt.getTime()) / (1000 * 60 * 60 * 24)),
      }))
      .sort((a, b) => b.ageDays - a.ageDays);
    return { rows: rowsOut };
  },
};
