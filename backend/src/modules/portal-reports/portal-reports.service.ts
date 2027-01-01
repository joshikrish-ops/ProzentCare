import { DataSource } from "typeorm";
import { AppDataSource } from "../../database/data-source";
import { Status } from "../../entities/master/Status";
import { Priority } from "../../entities/master/Priority";
import { Severity } from "../../entities/master/Severity";
import { Application } from "../../entities/master/Application";
import { portalReportsRepository, PortalReportTicketRow } from "./portal-reports.repository";
import {
  AgingReportDto,
  ApplicationReportDto,
  PortalReportFilter,
  PriorityReportDto,
  SeverityReportDto,
  StatusBreakdown,
  TicketSummaryReportDto,
} from "./portal-reports.types";

interface StatusFlags {
  code: string;
  name: string;
  isInitial: boolean;
  isResolved: boolean;
  isClosed: boolean;
}

/**
 * Round-3 gap-fix (finding #2, Sprint 17) — its own copy of
 * `dashboards.service.ts`'s `loadStatusFlags()`, indexed **by id** (not by
 * code): the tenant `Ticket.statusId` column is an id, not a code — same
 * reason `dashboards.service.ts`'s Customer Dashboard reducer (which also
 * reads tenant `Ticket` rows directly) uses `byId` while `reports.service.ts`
 * (which reads the master-store `support_ticket_index`, denormalized with a
 * `statusCode` column) uses `byCode`. Deliberately not shared across modules
 * — see `reports.service.ts`'s doc comment on the same function for why.
 */
async function loadStatusFlags(): Promise<Map<string, StatusFlags>> {
  const statuses = await AppDataSource.getRepository(Status).find();
  const byId = new Map<string, StatusFlags>();
  for (const s of statuses) {
    byId.set(s.id, { code: s.code, name: s.name, isInitial: s.isInitial, isResolved: s.isResolved, isClosed: s.isClosed });
  }
  return byId;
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

/** Groups filtered tenant ticket rows by an arbitrary key, producing one `StatusBreakdown` per group — the shared shape behind the Application/Priority/Severity reports. */
function groupBy<T>(
  rows: PortalReportTicketRow[],
  statusById: Map<string, StatusFlags>,
  keyOf: (row: PortalReportTicketRow) => string,
  makeRow: (key: string, breakdown: StatusBreakdown, sample: PortalReportTicketRow) => T,
): T[] {
  const groups = new Map<string, { breakdown: StatusBreakdown; sample: PortalReportTicketRow }>();
  for (const row of rows) {
    const key = keyOf(row);
    if (!groups.has(key)) groups.set(key, { breakdown: emptyBreakdown(), sample: row });
    addToBreakdown(groups.get(key)!.breakdown, statusById.get(row.statusId));
  }
  return [...groups.entries()]
    .map(([key, { breakdown, sample }]) => makeRow(key, breakdown, sample))
    .sort((a, b) => (b as unknown as StatusBreakdown).total - (a as unknown as StatusBreakdown).total);
}

export const portalReportsService = {
  /** Ticket Summary — Total/Open/In Progress/Resolved/Closed, plus a per-status breakdown table. */
  async ticketSummary(ds: DataSource, filter: PortalReportFilter, scopeCreatedBy?: string): Promise<TicketSummaryReportDto> {
    const [rows, statusById] = await Promise.all([
      portalReportsRepository.fetchTenantTicketRows(ds, filter, scopeCreatedBy),
      loadStatusFlags(),
    ]);
    const totals = emptyBreakdown();
    const perStatus = new Map<string, number>();
    for (const row of rows) {
      addToBreakdown(totals, statusById.get(row.statusId));
      perStatus.set(row.statusId, (perStatus.get(row.statusId) ?? 0) + 1);
    }
    const rowsOut = [...perStatus.entries()]
      .map(([statusId, count]) => ({ statusId, statusName: statusById.get(statusId)?.name ?? statusId, count }))
      .sort((a, b) => b.count - a.count);
    return { totals, rows: rowsOut };
  },

  /** Application Report — tickets by application. */
  async application(ds: DataSource, filter: PortalReportFilter, scopeCreatedBy?: string): Promise<ApplicationReportDto> {
    const [rows, statusById, applications] = await Promise.all([
      portalReportsRepository.fetchTenantTicketRows(ds, filter, scopeCreatedBy),
      loadStatusFlags(),
      AppDataSource.getRepository(Application).find(),
    ]);
    const nameById = new Map(applications.map((a) => [a.id, a.name]));
    const rowsOut = groupBy(
      rows,
      statusById,
      (r) => r.applicationId,
      (applicationId, breakdown) => ({
        applicationId,
        applicationName: nameById.get(applicationId) ?? applicationId,
        ...breakdown,
      }),
    );
    return { rows: rowsOut };
  },

  /** Priority Report — tickets by priority. */
  async priority(ds: DataSource, filter: PortalReportFilter, scopeCreatedBy?: string): Promise<PriorityReportDto> {
    const [rows, statusById, priorities] = await Promise.all([
      portalReportsRepository.fetchTenantTicketRows(ds, filter, scopeCreatedBy),
      loadStatusFlags(),
      AppDataSource.getRepository(Priority).find(),
    ]);
    const byId = new Map(priorities.map((p) => [p.id, p]));
    const rowsOut = groupBy(
      rows,
      statusById,
      (r) => r.priorityId,
      (priorityId, breakdown) => ({
        priorityId,
        priorityCode: byId.get(priorityId)?.code ?? priorityId,
        priorityName: byId.get(priorityId)?.name ?? priorityId,
        ...breakdown,
      }),
    );
    return { rows: rowsOut };
  },

  /** Severity Report — tickets by severity. */
  async severity(ds: DataSource, filter: PortalReportFilter, scopeCreatedBy?: string): Promise<SeverityReportDto> {
    const [rows, statusById, severities] = await Promise.all([
      portalReportsRepository.fetchTenantTicketRows(ds, filter, scopeCreatedBy),
      loadStatusFlags(),
      AppDataSource.getRepository(Severity).find(),
    ]);
    const byId = new Map(severities.map((s) => [s.id, s]));
    const rowsOut = groupBy(
      rows,
      statusById,
      (r) => r.severityId,
      (severityId, breakdown) => ({
        severityId,
        severityCode: byId.get(severityId)?.code ?? severityId,
        severityName: byId.get(severityId)?.name ?? severityId,
        ...breakdown,
      }),
    );
    return { rows: rowsOut };
  },

  /** Aging Report — open tickets only, oldest first (same rule as the vendor aging report in `reports.service.ts`). */
  async aging(ds: DataSource, filter: PortalReportFilter, scopeCreatedBy?: string): Promise<AgingReportDto> {
    const [rows, statusById, applications, priorities, severities] = await Promise.all([
      portalReportsRepository.fetchTenantTicketRows(ds, filter, scopeCreatedBy),
      loadStatusFlags(),
      AppDataSource.getRepository(Application).find(),
      AppDataSource.getRepository(Priority).find(),
      AppDataSource.getRepository(Severity).find(),
    ]);
    const applicationNameById = new Map(applications.map((a) => [a.id, a.name]));
    const priorityCodeById = new Map(priorities.map((p) => [p.id, p.code]));
    const severityCodeById = new Map(severities.map((s) => [s.id, s.code]));

    const now = Date.now();
    const openRows = rows.filter((r) => {
      const f = statusById.get(r.statusId);
      return f && !f.isResolved && !f.isClosed;
    });
    const rowsOut = openRows
      .map((r) => ({
        ticketId: r.id,
        ticketNumber: r.ticketNumber,
        applicationName: applicationNameById.get(r.applicationId) ?? r.applicationId,
        priorityCode: priorityCodeById.get(r.priorityId) ?? r.priorityId,
        severityCode: severityCodeById.get(r.severityId) ?? r.severityId,
        statusName: statusById.get(r.statusId)?.name ?? r.statusId,
        createdAt: r.createdAt.toISOString(),
        ageDays: Math.floor((now - r.createdAt.getTime()) / (1000 * 60 * 60 * 24)),
      }))
      .sort((a, b) => b.ageDays - a.ageDays);
    return { rows: rowsOut };
  },
};
