import { DataSource } from "typeorm";
import { AppDataSource } from "../../database/data-source";
import { Customer } from "../../entities/master/Customer";
import { Status } from "../../entities/master/Status";
import { Workflow } from "../../entities/master/Workflow";
import { WorkflowTransitionHistory } from "../../entities/tenant/WorkflowTransitionHistory";
import { AppError } from "../../utils/AppError";
import { ticketsRepository } from "../tickets/tickets.repository";
import { loadDefinition, statusMap } from "./definition";
import { transitionGateReason } from "./gates";
import { actorBlockReason, ensureInstance } from "./runtime";

/** What the workflow panel on a ticket shows a vendor user. */
export async function ticketWorkflow(ds: DataSource, customer: Customer, ticketId: string, userId: string) {
  const ticket = await ticketsRepository.findById(ds, ticketId);
  if (!ticket) throw AppError.notFound("TICKET_NOT_FOUND", "Ticket not found");

  const instance = await ensureInstance(ds, customer.id, ticket);
  const [definition, workflow, history] = await Promise.all([
    loadDefinition(instance.workflowVersionId),
    AppDataSource.getRepository(Workflow).findOneBy({ id: instance.workflowId }),
    ds.getRepository(WorkflowTransitionHistory).find({ where: { ticketId }, order: { createdAt: "ASC" } }),
  ]);
  const statusIds = [...definition.states.map((s) => s.statusId), ...history.flatMap((h) => [h.fromStatusId, h.toStatusId]).filter(Boolean)] as string[];
  const statuses: Map<string, Status> = await statusMap(statusIds);
  const from = definition.states.find((s) => s.statusId === ticket.statusId);

  const availableTransitions = [];
  for (const transition of definition.transitions.filter((t) => t.isActive && t.fromStateId === from?.id)) {
    const statusId = definition.states.find((s) => s.id === transition.toStateId)!.statusId;
    const status = statuses.get(statusId);
    if (!status || status.status !== "active") continue;
    const blockedReason =
      (await actorBlockReason(transition, { kind: "vendor", id: userId })) ??
      (await transitionGateReason({ ds, customer, ticket, definition, transition, fromStatusId: ticket.statusId, targetStatusId: statusId, override: false }));
    availableTransitions.push({
      transitionId: transition.id,
      name: transition.transitionName,
      statusId,
      statusName: status.name,
      commentRequired: transition.commentRequired,
      approvalDefinitionId: transition.approvalDefinitionId ?? null,
      blockedReason,
    });
  }

  return {
    instanceId: instance.id,
    workflowName: workflow?.workflowName ?? "Unknown",
    versionNumber: definition.version.versionNumber,
    allowOverride: definition.version.allowOverride,
    ticketVersion: ticket.version,
    currentStatusId: ticket.statusId,
    availableTransitions,
    history: history.map((h) => ({
      id: h.id,
      fromStatus: statuses.get(h.fromStatusId ?? "")?.name ?? null,
      toStatus: statuses.get(h.toStatusId ?? "")?.name ?? null,
      actorName: h.actorName ?? null,
      source: h.triggerSource,
      reason: h.reason ?? null,
      result: h.result,
      detail: h.detail ?? null,
      createdAt: h.createdAt,
    })),
  };
}
