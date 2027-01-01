import { DataSource, In } from "typeorm";
import { AppDataSource } from "../../database/data-source";
import { Status } from "../../entities/master/Status";
import { LinkType, TicketLink } from "../../entities/tenant/TicketLink";
import { Ticket } from "../../entities/tenant/Ticket";
import { AppError } from "../../utils/AppError";
import { AUDIT_ACTIONS } from "../audit/auditLog.types";
import { ticketsRepository } from "../tickets/tickets.repository";
import { TicketActor, ticketsService } from "../tickets/tickets.service";

const links = (ds: DataSource) => ds.getRepository(TicketLink);

export type Relation = "parent" | "child" | "related";

/**
 * Links live in one customer's store, so a ticket can never be linked across
 * customers (§10A). A link changes neither ticket's status, SLA or assignment.
 */
export const ticketLinksService = {
  async list(ds: DataSource, ticketId: string) {
    const rows = await links(ds).find({ where: [{ sourceTicketId: ticketId }, { targetTicketId: ticketId }], order: { createdAt: "ASC" } });
    const otherIds = rows.map((r) => (r.sourceTicketId === ticketId ? r.targetTicketId : r.sourceTicketId));
    const [tickets, statuses] = await Promise.all([ds.getRepository(Ticket).findBy({ id: In(otherIds) }), AppDataSource.getRepository(Status).find()]);
    const items = rows.flatMap((r) => {
      const source = r.sourceTicketId === ticketId;
      const other = tickets.find((t) => t.id === (source ? r.targetTicketId : r.sourceTicketId));
      if (!other) return [];
      const status = statuses.find((s) => s.id === other.statusId);
      const relation: Relation = r.linkType === "RELATED" ? "related" : source ? "child" : "parent";
      return [{ id: r.id, relation, ticketId: other.id, ticketNumber: other.ticketNumber, summary: other.summary, statusName: status?.name ?? "Unknown", isOpen: !status?.isResolved && !status?.isClosed }];
    });
    return { items, openChildren: items.filter((i) => i.relation === "child" && i.isOpen).length };
  },

  /** `relation` is what the other ticket is to this one. */
  async add(ds: DataSource, ticketId: string, otherTicketNumber: string, relation: Relation, actor: TicketActor) {
    const ticket = await ticketsRepository.findById(ds, ticketId);
    if (!ticket) throw AppError.notFound("TICKET_NOT_FOUND", "Ticket not found");
    const other = await ds.getRepository(Ticket).findOneBy({ ticketNumber: otherTicketNumber.trim() });
    if (!other) throw AppError.badRequest("LINK_TICKET_NOT_FOUND", "No ticket with that number exists for this customer");
    if (other.id === ticket.id) throw AppError.badRequest("LINK_TO_SELF", "A ticket cannot be linked to itself");

    const linkType: LinkType = relation === "related" ? "RELATED" : "PARENT_CHILD";
    const [source, target] = relation === "parent" ? [other, ticket] : [ticket, other];

    await ds.transaction(async (manager) => {
      // Lock both tickets so two requests cannot give one child two parents.
      for (const id of [source.id, target.id].sort()) {
        await manager.getRepository(Ticket).findOne({ where: { id }, select: { id: true, version: true }, lock: { mode: "pessimistic_write" } });
      }
      const repo = manager.getRepository(TicketLink);
      const existing = await repo.findOne({ where: [{ sourceTicketId: source.id, targetTicketId: target.id }, { sourceTicketId: target.id, targetTicketId: source.id }] });
      if (existing) throw AppError.conflict("LINK_EXISTS", "These tickets are already linked");
      if (linkType === "PARENT_CHILD") {
        if (await repo.countBy({ targetTicketId: target.id, linkType })) throw AppError.badRequest("LINK_HAS_PARENT", `${target.ticketNumber} already has a parent`);
        if (await repo.countBy({ targetTicketId: source.id, linkType })) throw AppError.badRequest("LINK_DEPTH", `${source.ticketNumber} is a child, so it cannot have children`);
        if (await repo.countBy({ sourceTicketId: target.id, linkType })) throw AppError.badRequest("LINK_DEPTH", `${target.ticketNumber} has children, so it cannot become a child`);
      }
      await repo.save(repo.create({ sourceTicketId: source.id, targetTicketId: target.id, linkType, createdBy: actor.id }));
    });

    const describe = (a: Ticket, b: Ticket) => (linkType === "RELATED" ? `related to ${b.ticketNumber}` : a.id === source.id ? `parent of ${b.ticketNumber}` : `child of ${b.ticketNumber}`);
    await ticketsService.recordEvent(ds, source.id, "link", `Linked: ${describe(source, target)}`, actor, AUDIT_ACTIONS.TICKET_LINKED);
    await ticketsService.recordEvent(ds, target.id, "link", `Linked: ${describe(target, source)}`, actor, AUDIT_ACTIONS.TICKET_LINKED);
    return ticketLinksService.list(ds, ticketId);
  },

  async remove(ds: DataSource, ticketId: string, linkId: string, actor: TicketActor) {
    const link = await links(ds).findOneBy({ id: linkId });
    if (!link || (link.sourceTicketId !== ticketId && link.targetTicketId !== ticketId)) throw AppError.notFound("LINK_NOT_FOUND", "Link not found");
    const pair = await ds.getRepository(Ticket).findBy({ id: In([link.sourceTicketId, link.targetTicketId]) });
    await links(ds).delete({ id: linkId });
    for (const t of pair) {
      const other = pair.find((p) => p.id !== t.id);
      await ticketsService.recordEvent(ds, t.id, "link", `Link to ${other?.ticketNumber ?? "a ticket"} removed`, actor, AUDIT_ACTIONS.TICKET_UNLINKED);
    }
    return ticketLinksService.list(ds, ticketId);
  },
};
