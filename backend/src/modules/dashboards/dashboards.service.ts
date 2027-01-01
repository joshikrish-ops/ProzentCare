import { SupportLevel } from "../../entities/master/SupportLevel";
import { DataSource } from "typeorm";
import { AppDataSource } from "../../database/data-source";
import { Status } from "../../entities/master/Status";
import { Priority } from "../../entities/master/Priority";
import { Severity } from "../../entities/master/Severity";
import { Application } from "../../entities/master/Application";
import { Customer } from "../../entities/master/Customer";
import { User } from "../../entities/master/User";
import { ASSIGNABLE_ROLE_NAMES } from "../tickets/referenceLookup";
import { SLA_AT_RISK_LEAD_MINUTES } from "../support-tickets/support-tickets.repository";
import { dashboardsRepository, EscalationDashboardRow, SlaDashboardRow } from "./dashboards.repository";
import {
  AdminDashboardDto,
  AgingBucket,
  CustomerDashboardDto,
  CustomerDashboardFilter,
  DistributionSlice,
  SlaDashboardKpis,
  SupportDashboardDto,
  SupportDashboardFilter,
  TicketKpis,
  TrendPoint,
} from "./dashboards.types";

interface StatusFlags {
  code: string;
  name: string;
  isInitial: boolean;
  isResolved: boolean;
  isClosed: boolean;
}

/**
 * One fetch of the (small, seeded) `statuses` table, indexed both by id
 * (tenant `Ticket.statusId`) and by `code` (master-store
 * `support_ticket_index.statusCode`) — see dashboards.repository.ts's doc
 * comment for why this whole module reduces in application code rather
 * than a SQL aggregate, and this file's own header comment below for why
 * "In Progress"/"Reopened" key off `code` at all.
 */
async function loadStatusFlags(): Promise<{ byId: Map<string, StatusFlags>; byCode: Map<string, StatusFlags> }> {
  const statuses = await AppDataSource.getRepository(Status).find();
  const byId = new Map<string, StatusFlags>();
  const byCode = new Map<string, StatusFlags>();
  for (const s of statuses) {
    const flags: StatusFlags = { code: s.code, name: s.name, isInitial: s.isInitial, isResolved: s.isResolved, isClosed: s.isClosed };
    byId.set(s.id, flags);
    byCode.set(s.code, flags);
  }
  return { byId, byCode };
}

/**
 * "Open"/"Resolved"/"Closed" are derived entirely from the authoritative
 * `isInitial`/`isResolved`/`isClosed` flags (development plan §4's Phase-2
 * hook) — never a status name. "In Progress" and "Reopened" have no flag
 * combination of their own (the seeded list gives both `isResolved: false,
 * isClosed: false`, identical to New/Open/Assigned/Pending Customer/Pending
 * Vendor — see seedConfigData.ts's `STATUS_SEEDS`), so there is no flag-only
 * way to single them out. The PRD (§14) names them as two of Phase 1's
 * always-present default statuses, so this keys off their `code` — the
 * same stable, non-user-facing identifier this codebase already treats as
 * the portable key everywhere a display `name` is deliberately not
 * (`PRIORITY_SEEDS`/`STATUS_SEEDS`'s own `code` fields, the `PERMISSIONS`
 * constants, `priorityCode`/`severityCode`/`statusCode` denormalized onto
 * `support_ticket_index` for exactly this kind of cross-store use). If a
 * future sprint lets an admin rename or remove `IN_PROGRESS`/`REOPENED`
 * entirely, these two KPI cards degrade to zero rather than crash — they
 * are additive call-outs on top of the flag-driven "Open" bucket, not a
 * replacement for it.
 */
function computeKpis(flagsPerRow: StatusFlags[]): TicketKpis {
  let open = 0;
  let inProgress = 0;
  let resolved = 0;
  let closed = 0;
  let reopened = 0;
  for (const f of flagsPerRow) {
    if (f.isClosed) closed++;
    else if (f.isResolved) resolved++;
    else open++;
    if (f.code === "IN_PROGRESS") inProgress++;
    if (f.code === "REOPENED") reopened++;
  }
  return { total: flagsPerRow.length, open, inProgress, resolved, closed, reopened };
}

function tally(labels: Map<string, string>, keys: string[]): DistributionSlice[] {
  const counts = new Map<string, number>();
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  return [...counts.entries()]
    .map(([key, count]) => ({ key, label: labels.get(key) ?? key, count }))
    .sort((a, b) => b.count - a.count);
}

/** UTC calendar-day bucketing done in JS, not a DB date-truncation function — see dashboards.repository.ts's doc comment. */
function bucketByDay(dates: Date[]): TrendPoint[] {
  const counts = new Map<string, number>();
  for (const d of dates) {
    const key = d.toISOString().slice(0, 10);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()].map(([date, count]) => ({ date, count })).sort((a, b) => a.date.localeCompare(b.date));
}

const AGING_BUCKETS: { key: AgingBucket["key"]; label: string; minDays: number; maxDays: number }[] = [
  { key: "0-1", label: "0-1 days", minDays: 0, maxDays: 1 },
  { key: "1-3", label: "1-3 days", minDays: 1, maxDays: 3 },
  { key: "3-7", label: "3-7 days", minDays: 3, maxDays: 7 },
  { key: "7-14", label: "7-14 days", minDays: 7, maxDays: 14 },
  { key: "14+", label: "14+ days", minDays: 14, maxDays: Infinity },
];

/** PRD §31/§30 "Age of open tickets" — computed from `createdAt` over currently-open rows only (caller filters to `!isResolved && !isClosed` first). Always returns all five buckets, zero-filled, so the chart's x-axis never shifts based on what happens to be empty. */
function bucketAging(dates: Date[]): AgingBucket[] {
  const now = Date.now();
  const buckets = AGING_BUCKETS.map((b) => ({ key: b.key, label: b.label, count: 0 }));
  for (const d of dates) {
    const ageDays = (now - d.getTime()) / (1000 * 60 * 60 * 24);
    const bucketIndex = AGING_BUCKETS.findIndex((b) => ageDays >= b.minDays && ageDays < b.maxDays);
    if (bucketIndex >= 0) buckets[bucketIndex].count++;
  }
  return buckets;
}

/**
 * Sprint 26 (Dashboards) — the compliance-rate formula behind every
 * dashboard variant's SLA KPI block (`SlaDashboardKpis`), regardless of
 * which store the rows came from (tenant `SlaInstance` for the Customer
 * Dashboard, master `SlaInstanceIndex` for Support/Admin — both reduce to
 * the same `SlaDashboardRow` shape, see dashboards.repository.ts). A
 * dimension's compliance percent is `COMPLETED / (COMPLETED + BREACHED)`
 * among cycles that reached either terminal state in the filtered window —
 * `RUNNING`/`PAUSED`/`NOT_STARTED`/`CANCELLED`/`NOT_ASSIGNED` cycles haven't
 * resolved one way or the other yet, so they're excluded from the rate
 * rather than counted as either a hit or a miss. Returns `null` (not `0`)
 * when the denominator is zero, so a freshly-filtered, empty dashboard
 * reads as "no data yet," never "0% compliant." `atRisk` reuses the exact
 * same fixed-lead-time approximation the Ticket Queue's own "At Risk"
 * filter already uses (`SLA_AT_RISK_LEAD_MINUTES`, support-tickets.repository.ts)
 * rather than a second, differently-tuned threshold for dashboards.
 */
export function computeSlaKpis(rows: SlaDashboardRow[], now: Date = new Date()): SlaDashboardKpis {
  let responseCompleted = 0;
  let responseBreached = 0;
  let resolutionCompleted = 0;
  let resolutionBreached = 0;
  let breachedInstances = 0;
  let atRiskInstances = 0;
  const atRiskBy = new Date(now.getTime() + SLA_AT_RISK_LEAD_MINUTES * 60_000);
  const responseTimes: number[] = [];
  const resolutionTimes: number[] = [];
  const average = (values: number[]) => (values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null);

  for (const r of rows) {
    if (r.createdAt && r.respondedAt) responseTimes.push((r.respondedAt.getTime() - r.createdAt.getTime()) / 60000);
    if (r.createdAt && r.resolvedAt) resolutionTimes.push((r.resolvedAt.getTime() - r.createdAt.getTime()) / 60000);

    if (r.responseState === "COMPLETED") responseCompleted++;
    else if (r.responseState === "BREACHED") responseBreached++;
    if (r.resolutionState === "COMPLETED") resolutionCompleted++;
    else if (r.resolutionState === "BREACHED") resolutionBreached++;

    const isBreached = r.responseState === "BREACHED" || r.resolutionState === "BREACHED";
    if (isBreached) breachedInstances++;

    const responseAtRisk = r.responseState === "RUNNING" && !!r.responseDueAt && r.responseDueAt <= atRiskBy;
    const resolutionAtRisk = r.resolutionState === "RUNNING" && !!r.resolutionDueAt && r.resolutionDueAt <= atRiskBy;
    if (responseAtRisk || resolutionAtRisk) atRiskInstances++;
  }

  const responseTerminal = responseCompleted + responseBreached;
  const resolutionTerminal = resolutionCompleted + resolutionBreached;

  return {
    responseCompliancePercent: responseTerminal > 0 ? Math.round((responseCompleted / responseTerminal) * 100) : null,
    resolutionCompliancePercent: resolutionTerminal > 0 ? Math.round((resolutionCompleted / resolutionTerminal) * 100) : null,
    breached: breachedInstances,
    atRisk: atRiskInstances,
    responseBreached,
    resolutionBreached,
    completed: resolutionCompleted,
    averageResponseMinutes: average(responseTimes),
    averageResolutionMinutes: average(resolutionTimes),
  };
}

/**
 * A breach trend, one point per instance that breached on either dimension,
 * bucketed by `updatedAt` — the best available proxy for "when this cycle
 * most recently changed state" (neither `SlaInstance` nor `SlaInstanceIndex`
 * stores a dedicated "breached at" timestamp; `slaLifecycle.service.ts`/the
 * SLA Worker both patch the row's `updatedAt` at the exact moment a
 * dimension transitions to `BREACHED`, per Sprint 22/23's own centralized
 * sync). An instance breached on both dimensions still contributes only one
 * point, matching `computeSlaKpis()`'s own per-instance (not per-dimension)
 * breach count.
 */
function bucketBreachTrend(rows: SlaDashboardRow[]): TrendPoint[] {
  const breachedDates = rows.filter((r) => r.responseState === "BREACHED" || r.resolutionState === "BREACHED").map((r) => r.updatedAt);
  return bucketByDay(breachedDates);
}

/** An escalation trend from a tenant's own per-event `TicketEscalation` rows (Customer Dashboard only — see dashboards.repository.ts's doc comment for why the cross-customer variant buckets differently). */
function bucketEscalationTrend(rows: EscalationDashboardRow[]): TrendPoint[] {
  return bucketByDay(rows.map((r) => r.triggeredAt));
}

/** The cross-customer escalation trend, from `SupportTicketIndex.lastEscalatedAt` — one point per ticket's most recent escalation, not one per escalation event (see `fetchEscalatedIndexRows()`'s doc comment). */
function bucketEscalationIndexTrend(rows: { lastEscalatedAt: Date | null }[]): TrendPoint[] {
  return bucketByDay(rows.map((r) => r.lastEscalatedAt).filter((d): d is Date => Boolean(d)));
}

async function supportLevelDistribution(rows: { supportLevelId?: string | null }[]): Promise<DistributionSlice[]> {
  const levels = await AppDataSource.getRepository(SupportLevel).find({ order: { level: "ASC" } });
  return levels.map((l) => ({ key: l.id, label: l.code, count: rows.filter((r) => r.supportLevelId === l.id).length }));
}

export const dashboardsService = {
  /** PRD §29 — the caller's own tenant store, per `customerDashboardFilterSchema`. */
  async getCustomerDashboard(ds: DataSource, filter: CustomerDashboardFilter): Promise<CustomerDashboardDto> {
    const [rows, { byId: statusById }, priorities, severities, applications, slaRows, escalationRows] = await Promise.all([
      dashboardsRepository.fetchTenantTicketRows(ds, filter),
      loadStatusFlags(),
      AppDataSource.getRepository(Priority).find(),
      AppDataSource.getRepository(Severity).find(),
      AppDataSource.getRepository(Application).find(),
      dashboardsRepository.fetchTenantSlaInstanceRows(ds, filter),
      dashboardsRepository.fetchTenantEscalationRows(ds, filter),
    ]);

    const priorityNames = new Map(priorities.map((p) => [p.id, p.name]));
    const severityNames = new Map(severities.map((s) => [s.id, s.name]));
    const applicationNames = new Map(applications.map((a) => [a.id, a.name]));

    const flagsPerRow = rows.map((r) => statusById.get(r.statusId)).filter((f): f is StatusFlags => Boolean(f));
    const kpis = computeKpis(flagsPerRow);

    const statusLabelById = new Map<string, string>();
    for (const [id, f] of statusById) statusLabelById.set(id, f.name);

    const triggerTypeLabels = new Map(escalationRows.map((r) => [r.triggerType, r.triggerType]));

    return {
      kpis,
      byStatus: tally(statusLabelById, rows.map((r) => r.statusId)),
      byPriority: tally(priorityNames, rows.map((r) => r.priorityId)),
      bySeverity: tally(severityNames, rows.map((r) => r.severityId)),
      byApplication: tally(applicationNames, rows.map((r) => r.applicationId)),
      trend: bucketByDay(rows.map((r) => r.createdAt)),
      sla: computeSlaKpis(slaRows),
      slaBreachTrend: bucketBreachTrend(slaRows),
      escalatedTickets: new Set(escalationRows.map((r) => r.ticketId)).size,
      escalationTrend: bucketEscalationTrend(escalationRows),
      escalationsByTriggerType: tally(triggerTypeLabels, escalationRows.map((r) => r.triggerType)),
    };
  },

  /** PRD §30 — the master-store cross-customer index, per `supportDashboardFilterSchema`. */
  async getSupportDashboard(filter: SupportDashboardFilter, currentUserId: string): Promise<SupportDashboardDto> {
    const [rows, { byCode: statusByCode }, slaRows, escalatedRows] = await Promise.all([
      dashboardsRepository.fetchIndexRows(filter),
      loadStatusFlags(),
      dashboardsRepository.fetchSlaIndexRows(filter),
      dashboardsRepository.fetchEscalatedIndexRows(filter),
    ]);

    const flagsPerRow = rows.map((r) => statusByCode.get(r.statusCode)).filter((f): f is StatusFlags => Boolean(f));
    const baseKpis = computeKpis(flagsPerRow);

    let unassigned = 0;
    let myTickets = 0;
    let critical = 0;
    let highPriority = 0;
    for (const r of rows) {
      if (!r.assigneeId) unassigned++;
      if (r.assigneeId === currentUserId) myTickets++;
      // PRD §11's fixed initial priority codes (P1 Critical, P2 High) — the
      // same "code is the stable identifier, name is the editable label"
      // convention this function's own doc comment above explains for
      // IN_PROGRESS/REOPENED.
      if (r.priorityCode === "P1") critical++;
      if (r.priorityCode === "P2") highPriority++;
    }

    const priorityLabels = new Map(rows.map((r) => [r.priorityCode, r.priorityCode]));
    const severityLabels = new Map(rows.map((r) => [r.severityCode, r.severityCode]));
    const applicationLabels = new Map(rows.map((r) => [r.applicationId, r.applicationName]));

    const assigneeLabels = new Map<string, string>();
    const assigneeKeys: string[] = [];
    for (const r of rows) {
      if (!r.assigneeId) continue;
      assigneeLabels.set(r.assigneeId, r.assigneeName ?? r.assigneeId);
      assigneeKeys.push(r.assigneeId);
    }

    const openRows = rows.filter((r) => {
      const f = statusByCode.get(r.statusCode);
      return f && !f.isResolved && !f.isClosed;
    });

    return {
      kpis: { ...baseKpis, unassigned, myTickets, critical, highPriority },
      byPriority: tally(priorityLabels, rows.map((r) => r.priorityCode)),
      bySeverity: tally(severityLabels, rows.map((r) => r.severityCode)),
      byApplication: tally(applicationLabels, rows.map((r) => r.applicationId)),
      engineerWorkload: tally(assigneeLabels, assigneeKeys),
      aging: bucketAging(openRows.map((r) => r.createdAt)),
      trend: bucketByDay(rows.map((r) => r.createdAt)),
      sla: computeSlaKpis(slaRows),
      slaBreachTrend: bucketBreachTrend(slaRows),
      escalatedTickets: escalatedRows.length,
      escalationTrend: bucketEscalationIndexTrend(escalatedRows),
      bySupportLevel: await supportLevelDistribution(openRows),
    };
  },

  /** PRD §26.1 — whole-platform snapshot, no filters. */
  async getAdminDashboard(): Promise<AdminDashboardDto> {
    const [customers, users, applications, indexRows, { byId: statusById }, supportUsers, slaRows, escalatedTickets] = await Promise.all([
      AppDataSource.getRepository(Customer).count(),
      AppDataSource.getRepository(User).count(),
      AppDataSource.getRepository(Application).count(),
      dashboardsRepository.fetchAllIndexRows(),
      loadStatusFlags(),
      AppDataSource.getRepository(User).find({ where: { status: "active" }, relations: { role: true } }),
      dashboardsRepository.fetchAllSlaIndexRows(),
      dashboardsRepository.countAllEscalatedIndexRows(),
    ]);

    let openTickets = 0;
    let closedTickets = 0;
    for (const row of indexRows) {
      const f = statusById.get(row.statusId);
      if (!f) continue;
      if (f.isClosed) closedTickets++;
      else openTickets++;
    }

    const activeSupportUsers = supportUsers.filter((u) => ASSIGNABLE_ROLE_NAMES.has(u.role.name)).length;

    const open = indexRows.filter((r) => statusById.get(r.statusId)?.isClosed === false && !statusById.get(r.statusId)?.isResolved);

    return {
      customers,
      users,
      applications,
      openTickets,
      closedTickets,
      activeSupportUsers,
      sla: computeSlaKpis(slaRows),
      escalatedTickets,
      bySupportLevel: await supportLevelDistribution(open),
    };
  },
};
