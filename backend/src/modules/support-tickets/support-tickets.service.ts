import { PaginatedResult, PaginationQuery, buildPaginatedResult } from "../../utils/pagination";
import { supportTicketsRepository, SupportQueueFilter } from "./support-tickets.repository";
import { ticketsService } from "../tickets/tickets.service";
import { supportGroupsRepository } from "../support-groups/support-groups.repository";
import { AssignableUserDto, SupportQueueItemDto, SupportTicketFormOptionsDto } from "../tickets/tickets.types";

export const supportTicketsService = {
  /** PRD §25.2 Ticket Queue — reads the master-store index only (see support-tickets.repository.ts's doc comment), never a tenant connection. */
  async listQueue(query: PaginationQuery, filter: SupportQueueFilter): Promise<PaginatedResult<SupportQueueItemDto>> {
    const { items, total } = await supportTicketsRepository.listQueue(query, filter);
    const dtos: SupportQueueItemDto[] = items.map((t) => ({
      ticketId: t.ticketId,
      ticketNumber: t.ticketNumber,
      customerId: t.customerId,
      customerName: t.customerName,
      applicationId: t.applicationId,
      applicationName: t.applicationName,
      moduleName: t.moduleName ?? null,
      ticketTypeId: t.ticketTypeId,
      ticketTypeName: t.ticketTypeName,
      priorityId: t.priorityId,
      priorityCode: t.priorityCode,
      severityId: t.severityId,
      severityCode: t.severityCode,
      statusId: t.statusId,
      statusCode: t.statusCode,
      assigneeId: t.assigneeId ?? null,
      assigneeName: t.assigneeName ?? null,
      summary: t.summary,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      slaResponseState: t.slaResponseState ?? null,
      slaResolutionState: t.slaResolutionState ?? null,
      slaResponseDueAt: t.slaResponseDueAt ?? null,
      slaResolutionDueAt: t.slaResolutionDueAt ?? null,
    }));
    return buildPaginatedResult(dtos, total, query.page, query.pageSize);
  },

  async listAssignableUsers(): Promise<AssignableUserDto[]> {
    const users = await supportTicketsRepository.listAssignableUsers();
    return users.map((u) => ({ id: u.id, name: `${u.firstName} ${u.lastName}`, roleName: u.role.name }));
  },

  /**
   * The customer-portal's own form-options (Sprint 5), plus the vendor-only
   * dropdowns Support Ticket Details still needs: PRD §25.3's
   * assignable-users list (`statuses` now comes from `base` itself — see
   * Round-3 gap-fix note below) and, as of Sprint 24, active support groups
   * for the manual-escalation dialog's target dropdown.
   */
  async getFormOptions(): Promise<SupportTicketFormOptionsDto> {
    const [base, assignableUsers, groupsPage] = await Promise.all([
      ticketsService.getFormOptions(),
      supportTicketsService.listAssignableUsers(),
      supportGroupsRepository.list({ page: 1, pageSize: 500, sortDir: "ASC", sortBy: "name" }),
    ]);

    const supportGroups = groupsPage.items
      .filter((g) => g.status === "active")
      .map((g) => ({ id: g.id, name: g.name, supportLevelName: g.supportLevel.name }));

    return { ...base, assignableUsers, supportGroups };
  },
};
