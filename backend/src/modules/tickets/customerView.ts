import { TicketDto } from "./tickets.types";

/**
 * The customer portal's view of a ticket (Phase 2 PRD §84, §41, AC21): how the
 * vendor routes and escalates work stays internal. Every portal response that
 * carries a full ticket goes through here, whichever service method built it.
 */
export function toCustomerTicket(ticket: TicketDto): TicketDto {
  return {
    ...ticket,
    rootCause: null,
    correctiveAction: null,
    allowedStatusIds: [],
    history: ticket.history.filter((h) => !h.eventType.startsWith("internal_note_") && !h.eventType.startsWith("escalat")),
    comments: ticket.comments.filter((c) => !c.isInternal),
    sla: ticket.sla ? { ...ticket.sla, events: [], pauses: [] } : null,
    supportLevelId: null,
    supportLevelName: null,
    supportGroupId: null,
    supportGroupName: null,
    escalationLevel: 0,
    escalations: [],
  };
}
