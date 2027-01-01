import { In, MoreThanOrEqual } from "typeorm";
import { AppDataSource } from "../../database/data-source";
import { tenantConnectionManager } from "../../database/tenant-connection-manager";
import { SlaInstanceIndex } from "../../entities/master/SlaInstanceIndex";
import { SupportTicketIndex } from "../../entities/master/SupportTicketIndex";
import { SupportGroup } from "../../entities/master/SupportGroup";
import { SupportLevel } from "../../entities/master/SupportLevel";
import { TicketEscalation } from "../../entities/tenant/TicketEscalation";
import { customersRepository } from "../customers/customers.repository";
import { computeSlaKpis } from "../dashboards/dashboards.service";
import { logger } from "../../config/logger";
import { SlaReportFilter } from "./reports-sla.types";

/** A report as a table: the screen and the CSV export both render exactly this. */
export interface TableReportDto {
  columns: string[];
  rows: Array<Array<string | number>>;
}

export const TABLE_REPORT_KEYS = ["response", "resolution", "compliance-by-application", "compliance-by-engineer", "aging", "escalation-history"] as const;
export type TableReportKey = (typeof TABLE_REPORT_KEYS)[number];

const iso = (date?: Date | null) => (date ? date.toISOString() : "");
const minutesFrom = (start: Date, end?: Date | null) => (end ? Math.round((end.getTime() - start.getTime()) / 60000) : "");

function inRange(date: Date, filter: SlaReportFilter): boolean {
  return (!filter.createdFrom || date >= filter.createdFrom) && (!filter.createdTo || date <= filter.createdTo);
}

async function slaRows(filter: SlaReportFilter) {
  const where: Record<string, unknown> = {};
  if (filter.customerId) where.customerId = filter.customerId;
  if (filter.priorityId) where.priorityId = filter.priorityId;
  const rows = (await AppDataSource.getRepository(SlaInstanceIndex).find({ where, order: { createdAt: "DESC" } })).filter((r) =>
    inRange(r.createdAt, filter),
  );
  const tickets = rows.length
    ? await AppDataSource.getRepository(SupportTicketIndex).find({ where: { ticketId: In([...new Set(rows.map((r) => r.ticketId))]) } })
    : [];
  const ticketById = new Map(tickets.map((t) => [t.ticketId, t]));
  return rows.map((row) => ({ row, ticket: ticketById.get(row.ticketId) }));
}

type SlaRow = Awaited<ReturnType<typeof slaRows>>[number];

function compliance(label: string, rows: SlaRow[], keyOf: (r: SlaRow) => string): TableReportDto {
  const groups = new Map<string, SlaRow[]>();
  for (const r of rows) groups.set(keyOf(r), [...(groups.get(keyOf(r)) ?? []), r]);
  return {
    columns: [label, "SLA cycles", "Response compliance %", "Resolution compliance %", "Breached", "At risk"],
    rows: [...groups.entries()]
      .sort((a, b) => b[1].length - a[1].length)
      .map(([key, group]) => {
        const kpis = computeSlaKpis(
          group.map(({ row }) => ({
            responseState: row.responseState,
            resolutionState: row.resolutionState,
            responseDueAt: row.responseDueAt ?? null,
            resolutionDueAt: row.resolutionDueAt ?? null,
            updatedAt: row.updatedAt,
          })),
        );
        return [key, group.length, kpis.responseCompliancePercent ?? "", kpis.resolutionCompliancePercent ?? "", kpis.breached, kpis.atRisk];
      }),
  };
}

/** One row per escalation, read from each tenant that has escalated tickets. */
async function escalationHistory(filter: SlaReportFilter): Promise<TableReportDto> {
  const where: Record<string, unknown> = { escalationLevel: MoreThanOrEqual(1) };
  if (filter.customerId) where.customerId = filter.customerId;
  if (filter.priorityId) where.priorityId = filter.priorityId;
  const tickets = await AppDataSource.getRepository(SupportTicketIndex).find({ where });
  const [groups, levels] = await Promise.all([
    AppDataSource.getRepository(SupportGroup).find(),
    AppDataSource.getRepository(SupportLevel).find(),
  ]);
  const groupName = (id?: string | null) => groups.find((g) => g.id === id)?.name ?? "";

  const found: Array<{ at: Date; cells: Array<string | number> }> = [];
  for (const customerId of new Set(tickets.map((t) => t.customerId))) {
    try {
      const customer = await customersRepository.findById(customerId);
      if (!customer || customer.provisioningStatus !== "provisioned") continue;
      const ds = await tenantConnectionManager.getConnection(customer);
      const ticketById = new Map(tickets.filter((t) => t.customerId === customerId).map((t) => [t.ticketId, t]));
      const events = await ds.getRepository(TicketEscalation).find({
        where: { ticket: { id: In([...ticketById.keys()]) } },
        relations: { ticket: true },
      });
      for (const e of events.filter((e) => inRange(e.triggeredAt, filter))) {
        const ticket = ticketById.get(e.ticket.id)!;
        found.push({
          at: e.triggeredAt,
          cells: [
            ticket.ticketNumber,
            ticket.customerName,
            ticket.priorityCode,
            groupName(e.fromSupportGroupId),
            groupName(e.toSupportGroupId),
            levels.find((l) => l.id === groups.find((g) => g.id === e.toSupportGroupId)?.supportLevel?.id)?.code ?? "",
            e.triggerType,
            e.notes ?? "",
            e.escalatedByName ?? "",
            iso(e.triggeredAt),
            e.status,
            iso(e.acknowledgedAt),
          ],
        });
      }
    } catch (err) {
      logger.error("Escalation report: a customer could not be read", { customerId, error: err instanceof Error ? err.message : err });
    }
  }
  return {
    columns: ["Ticket", "Customer", "Priority", "From group", "To group", "To level", "Trigger", "Reason", "Escalated by", "Escalated at", "Status", "Acknowledged at"],
    rows: found.sort((a, b) => b.at.getTime() - a.at.getTime()).map((f) => f.cells),
  };
}

export async function runTableReport(key: TableReportKey, filter: SlaReportFilter, now: Date = new Date()): Promise<TableReportDto> {
  if (key === "escalation-history") return escalationHistory(filter);
  const rows = await slaRows(filter);

  switch (key) {
    case "compliance-by-application":
      return compliance("Application", rows, (r) => r.ticket?.applicationName ?? "Unknown");
    case "compliance-by-engineer":
      return compliance("Engineer", rows, (r) => r.ticket?.assigneeName ?? "Unassigned");
    case "response":
    case "resolution": {
      const title = key === "response" ? "Response" : "Resolution";
      return {
        columns: ["Ticket", "Customer", "Priority", `${title} state`, "Target (min)", "Due", "Completed", "Elapsed (min)", "Paused (min)"],
        rows: rows.map(({ row }) => {
          const done = key === "response" ? row.respondedAt : row.resolvedAt;
          return [
            row.ticketNumber,
            row.customerName,
            row.priorityCode,
            row[`${key}State`],
            row[`${key}TargetMinutes`] ?? "",
            iso(row[`${key}DueAt`]),
            iso(done),
            minutesFrom(row.createdAt, done),
            row.pausedMinutes ?? 0,
          ];
        }),
      };
    }
    case "aging":
      return {
        columns: ["Ticket", "Customer", "Priority", "Assignee", "Age (days)", "Age band", "Resolution state", "Resolution due"],
        rows: rows
          .filter(({ row }) => row.isActive)
          .sort((a, b) => a.row.createdAt.getTime() - b.row.createdAt.getTime())
          .map(({ row, ticket }) => {
            const days = Math.floor((now.getTime() - row.createdAt.getTime()) / 86400000);
            const band = days < 1 ? "0-1" : days < 3 ? "1-3" : days < 7 ? "3-7" : days < 14 ? "7-14" : "14+";
            return [row.ticketNumber, row.customerName, row.priorityCode, ticket?.assigneeName ?? "Unassigned", days, band, row.resolutionState, iso(row.resolutionDueAt)];
          }),
      };
  }
}
