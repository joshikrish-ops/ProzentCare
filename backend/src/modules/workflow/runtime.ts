import { DataSource, EntityManager } from "typeorm";
import { Status } from "../../entities/master/Status";
import { SupportGroupMember } from "../../entities/master/SupportGroupMember";
import { User } from "../../entities/master/User";
import { WorkflowTransition } from "../../entities/master/WorkflowTransition";
import { AppDataSource } from "../../database/data-source";
import { Ticket } from "../../entities/tenant/Ticket";
import { WorkflowInstance } from "../../entities/tenant/WorkflowInstance";
import { TransitionResult, TriggerSource, WorkflowTransitionHistory } from "../../entities/tenant/WorkflowTransitionHistory";
import { AppError } from "../../utils/AppError";
import { Definition, loadDefinition, resolveWorkflow } from "./definition";
import { Condition, evaluateCondition, parseJson, ticketFacts } from "./conditions";

type Db = DataSource | EntityManager;

export function ticketSelectors(ticket: Ticket, customerId: string) {
  return {
    customerId,
    applicationId: ticket.applicationId,
    applicationModuleId: ticket.moduleId ?? null,
    ticketTypeId: ticket.ticketTypeId,
    categoryId: ticket.categoryId ?? null,
    priorityId: ticket.priorityId,
    severityId: ticket.severityId,
  };
}

/** The ticket's workflow instance, created from the resolver on first use (also covers tickets that predate Phase 3). */
export async function ensureInstance(db: Db, customerId: string, ticket: Ticket): Promise<WorkflowInstance> {
  const repo = db.getRepository(WorkflowInstance);
  const existing = await repo.findOneBy({ ticketId: ticket.id });
  if (existing) return existing;

  const workflow = await resolveWorkflow(ticketSelectors(ticket, customerId));
  const definition = await loadDefinition(workflow.activeVersionId!);
  const state = definition.states.find((s) => s.statusId === ticket.statusId);
  try {
    return await repo.save(
      repo.create({
        ticketId: ticket.id,
        workflowId: workflow.id,
        workflowVersionId: workflow.activeVersionId!,
        currentStateId: state?.id ?? null,
        instanceStatus: "ACTIVE",
        snapshotJson: JSON.stringify({ workflow: workflow.workflowName, scope: ticketSelectors(ticket, customerId), initialStatusId: ticket.statusId }),
        startedAt: new Date(),
      }),
    );
  } catch (err) {
    // Lost a race to create it; the unique index on ticket_id keeps one.
    const winner = await repo.findOneBy({ ticketId: ticket.id });
    if (winner) return winner;
    throw err;
  }
}

export function findTransition(definition: Definition, fromStatusId: string, toStatusId: string): WorkflowTransition | undefined {
  const from = definition.states.find((s) => s.statusId === fromStatusId);
  const to = definition.states.find((s) => s.statusId === toStatusId);
  if (!from || !to) return undefined;
  return definition.transitions.find((t) => t.isActive && t.fromStateId === from.id && t.toStateId === to.id);
}

/** Effective SLA pause flags for a status inside a workflow: the state override, else the global status flag (§15). */
export function pauseFlags(definition: Definition, status: Status): { response: boolean; resolution: boolean } {
  const state = definition.states.find((s) => s.statusId === status.id);
  return {
    response: state?.responseSlaPauseOverride ?? status.pausesResponseSla,
    resolution: state?.resolutionSlaPauseOverride ?? status.pausesSla,
  };
}

export type TransitionActor = { kind: "vendor"; id: string } | { kind: "customer" } | { kind: "system" };

/** Role, group, customer-availability and automatic rules of §9.1. Permissions are checked by the caller. */
export async function actorBlockReason(transition: WorkflowTransition, actor: TransitionActor): Promise<string | null> {
  if (actor.kind === "system") return transition.isAutomatic ? null : "This transition is not automatic";
  if (actor.kind === "customer") return transition.customerAvailable ? null : "This action is not available to customers";

  const roles = parseJson<string[]>(transition.requiredRolesJson) ?? [];
  if (roles.length) {
    const user = await AppDataSource.getRepository(User).findOne({ where: { id: actor.id }, relations: { role: true } });
    if (!user?.role || !roles.includes(user.role.id)) return "Your role cannot perform this transition";
  }
  const groups = parseJson<string[]>(transition.requiredGroupsJson) ?? [];
  if (groups.length) {
    const memberships = await AppDataSource.getRepository(SupportGroupMember).find({ where: { user: { id: actor.id } }, relations: { supportGroup: true } });
    if (!memberships.some((m) => groups.includes(m.supportGroup.id))) return "Only members of a permitted support group can perform this transition";
  }
  return null;
}

/** Guard conditions and required fields on the ticket as it would be after the transition. */
export async function guardBlockReason(transition: WorkflowTransition, ticket: Ticket, extra: Record<string, unknown>, customFields: Record<string, unknown> = {}): Promise<string | null> {
  const facts = { ...ticketFacts(ticket), ...customFields, ...extra };
  const guard = parseJson<Condition>(transition.guardDefinitionJson);
  if (guard && !evaluateCondition(guard, facts)) return "A condition for this transition is not met";
  const missing = (parseJson<string[]>(transition.requiredFieldsJson) ?? []).filter((f) => {
    const v = facts[f];
    return v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
  });
  if (missing.length) return `Required before this transition: ${missing.join(", ")}`;
  if (transition.commentRequired && !extra.comment) return "A comment is required for this transition";
  return null;
}

export interface HistoryInput {
  instance: WorkflowInstance;
  transitionId?: string | null;
  fromStatusId: string;
  toStatusId: string;
  actorId: string;
  actorName: string;
  source: TriggerSource;
  reason?: string | null;
  result?: TransitionResult;
  detail?: string | null;
}

export async function writeHistory(db: Db, input: HistoryInput): Promise<void> {
  const repo = db.getRepository(WorkflowTransitionHistory);
  await repo.save(
    repo.create({
      workflowInstanceId: input.instance.id,
      ticketId: input.instance.ticketId,
      transitionId: input.transitionId ?? null,
      fromStatusId: input.fromStatusId,
      toStatusId: input.toStatusId,
      actorId: input.actorId,
      actorName: input.actorName,
      triggerSource: input.source,
      reason: input.reason?.slice(0, 500) ?? null,
      result: input.result ?? "SUCCESS",
      detail: input.detail?.slice(0, 500) ?? null,
    }),
  );
}

/** Row-locks the ticket inside the caller's transaction and refuses the write if someone else changed it first (§22.13). */
export async function assertTicketVersion(manager: EntityManager, ticketId: string, version: number): Promise<void> {
  const current = await manager.getRepository(Ticket).findOne({ where: { id: ticketId }, lock: { mode: "pessimistic_write" } });
  if (!current || current.version !== version) {
    throw AppError.conflict("TICKET_VERSION_CONFLICT", "This ticket changed since you opened it. Refresh and try again.");
  }
}
