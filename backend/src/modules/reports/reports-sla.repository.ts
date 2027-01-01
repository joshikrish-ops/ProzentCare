import { Between, LessThanOrEqual, MoreThanOrEqual } from "typeorm";
import { AppDataSource } from "../../database/data-source";
import { SlaInstanceIndex, SlaState } from "../../entities/master/SlaInstanceIndex";
import { SupportTicketIndex } from "../../entities/master/SupportTicketIndex";
import { SlaReportFilter } from "./reports-sla.types";

function dateRangeWhere(from?: Date, to?: Date) {
  if (from && to) return Between(from, to);
  if (from) return MoreThanOrEqual(from);
  if (to) return LessThanOrEqual(to);
  return undefined;
}

/** The shape every SLA compliance/breach report row is built from — one `SlaInstanceIndex` row's own compliance-relevant columns plus the customer/priority/ticket identifiers a report needs to group or list by (dashboards.repository.ts's `SlaDashboardRow` has no such identifiers, since a dashboard only ever aggregates the whole filtered set). */
export interface SlaReportSourceRow {
  ticketId: string;
  ticketNumber: string;
  customerId: string;
  customerName: string;
  priorityId: string;
  priorityCode: string;
  responseState: SlaState;
  resolutionState: SlaState;
  responseDueAt: Date | null;
  resolutionDueAt: Date | null;
  updatedAt: Date;
}

export interface EscalationReportSourceRow {
  ticketId: string;
  ticketNumber: string;
  customerName: string;
  applicationName: string;
  priorityCode: string;
  escalationLevel: number;
  lastEscalatedAt: Date | null;
}

export const reportsSlaRepository = {
  /** `sla-compliance-by-customer`/`sla-compliance-by-priority`/`sla-breach` all read this same filtered row set — grouping/listing happens in `reports-sla.service.ts`, not here. */
  async fetchSlaIndexRows(filter: SlaReportFilter): Promise<SlaReportSourceRow[]> {
    const where: Record<string, unknown> = {};
    if (filter.customerId) where.customerId = filter.customerId;
    if (filter.priorityId) where.priorityId = filter.priorityId;
    const createdAt = dateRangeWhere(filter.createdFrom, filter.createdTo);
    if (createdAt) where.createdAt = createdAt;

    const rows = await AppDataSource.getRepository(SlaInstanceIndex).find({
      select: {
        ticketId: true,
        ticketNumber: true,
        customerId: true,
        customerName: true,
        priorityId: true,
        priorityCode: true,
        responseState: true,
        resolutionState: true,
        responseDueAt: true,
        resolutionDueAt: true,
        updatedAt: true,
      },
      where,
    });
    return rows.map((r) => ({
      ticketId: r.ticketId,
      ticketNumber: r.ticketNumber,
      customerId: r.customerId,
      customerName: r.customerName,
      priorityId: r.priorityId,
      priorityCode: r.priorityCode,
      responseState: r.responseState,
      resolutionState: r.resolutionState,
      responseDueAt: r.responseDueAt ?? null,
      resolutionDueAt: r.resolutionDueAt ?? null,
      updatedAt: r.updatedAt,
    }));
  },

  /** `escalation` report — every `support_ticket_index` row ever escalated (`escalationLevel >= 1`), filtered by customer/priority and by `lastEscalatedAt` (not the ticket's own creation date — see `reports-sla.types.ts`'s doc comment). `applicationId` isn't a filter field on this report's own `SlaReportFilter` (kept identical to the compliance/breach reports' filter shape, so the one shared filter bar works across all four tabs), but `applicationName` is still selected for display, same as every other report's own denormalized display columns. */
  async fetchEscalatedIndexRows(filter: SlaReportFilter): Promise<EscalationReportSourceRow[]> {
    const where: Record<string, unknown> = { escalationLevel: MoreThanOrEqual(1) };
    if (filter.customerId) where.customerId = filter.customerId;
    if (filter.priorityId) where.priorityId = filter.priorityId;
    const lastEscalatedAt = dateRangeWhere(filter.createdFrom, filter.createdTo);
    if (lastEscalatedAt) where.lastEscalatedAt = lastEscalatedAt;

    const rows = await AppDataSource.getRepository(SupportTicketIndex).find({
      select: {
        ticketId: true,
        ticketNumber: true,
        customerName: true,
        applicationName: true,
        priorityCode: true,
        escalationLevel: true,
        lastEscalatedAt: true,
      },
      where,
    });
    return rows.map((r) => ({
      ticketId: r.ticketId,
      ticketNumber: r.ticketNumber,
      customerName: r.customerName,
      applicationName: r.applicationName,
      priorityCode: r.priorityCode,
      escalationLevel: r.escalationLevel,
      lastEscalatedAt: r.lastEscalatedAt ?? null,
    }));
  },
};
