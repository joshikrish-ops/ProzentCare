import { DataSource } from "typeorm";
import { logger } from "../../config/logger";
import { AppDataSource } from "../../database/data-source";
import { BusinessRule } from "../../entities/master/BusinessRule";
import { Customer } from "../../entities/master/Customer";
import { Priority } from "../../entities/master/Priority";
import { Severity } from "../../entities/master/Severity";
import { SupportGroup } from "../../entities/master/SupportGroup";
import { SupportLevel } from "../../entities/master/SupportLevel";
import { User } from "../../entities/master/User";
import { RuleExecution } from "../../entities/tenant/RuleExecution";
import { Ticket } from "../../entities/tenant/Ticket";
import { PERMISSIONS } from "../../constants/permissions";
import { approvalsService } from "../approvals/approvals.service";
import { AUDIT_ACTIONS } from "../audit/auditLog.types";
import { formsService, customFacts, loadValues, storeValues } from "../forms/forms.service";
import { notificationService } from "../notifications/notification.service";
import { slaLifecycleService } from "../sla/slaLifecycle.service";
import { supportGroupsRepository } from "../support-groups/support-groups.repository";
import { resolveAssignableUser, resolveSupportGroupById } from "../tickets/referenceLookup";
import { supportTicketIndexService } from "../tickets/supportTicketIndex.service";
import { ticketsRepository } from "../tickets/tickets.repository";
import { SYSTEM_ACTOR, TicketActor, ticketsService } from "../tickets/tickets.service";
import { Condition, evaluateCondition, parseJson, ticketFacts } from "../workflow/conditions";
import { loadDefinition } from "../workflow/definition";
import { DomainEvent, publish, registerConsumer, ruleChain } from "../workflow/outbox";
import { ensureInstance } from "../workflow/runtime";
import type { RuleAction } from "./rules.validation";

/** An event that a chain of this many rules led to is not processed further. */
const MAX_CHAIN = 5;

const actorFor = (rule: BusinessRule): TicketActor => ({
  ...SYSTEM_ACTOR,
  name: `Rule: ${rule.name}`.slice(0, 200),
  // A rule was configured by someone allowed to; ticket permissions do not apply to the system.
  permissions: new Set([PERMISSIONS.PRIORITY_OVERRIDE]),
});

/** Which single-valued thing an action writes, so two rules cannot silently overwrite each other. */
function writes(action: RuleAction): string | null {
  switch (action.type) {
    case "set_field": return action.field;
    case "set_custom_field": return `custom.${action.fieldCode}`;
    case "set_priority": return "priority";
    case "set_severity": return "severity";
    case "set_category": return "category";
    case "set_ticket_type": return "ticketType";
    case "assign": return "assignment";
    case "transition": return "status";
    default: return null;
  }
}

async function ticketOrThrow(ds: DataSource, id: string): Promise<Ticket> {
  const ticket = await ticketsRepository.findById(ds, id);
  if (!ticket) throw new Error("Ticket not found");
  return ticket;
}

/** Each action checks the current value first, so running it again changes nothing. */
async function perform(ds: DataSource, customer: Customer, rule: BusinessRule, ticketId: string, action: RuleAction): Promise<void> {
  const ticket = await ticketOrThrow(ds, ticketId);
  const actor = actorFor(rule);
  switch (action.type) {
    case "set_field":
      if (ticket[action.field] !== action.value) await ticketsService.updateTicketFields(ds, customer, ticket.id, { [action.field]: action.value }, actor, {});
      return;
    case "set_category":
      if (ticket.categoryId !== action.categoryId) await ticketsService.updateTicketFields(ds, customer, ticket.id, { categoryId: action.categoryId }, actor, {});
      return;
    case "set_ticket_type":
      if (ticket.ticketTypeId !== action.ticketTypeId) await ticketsService.updateTicketFields(ds, customer, ticket.id, { ticketTypeId: action.ticketTypeId }, actor, {});
      return;
    case "set_priority": {
      if (ticket.priorityId === action.priorityId) return;
      await AppDataSource.getRepository(Priority).findOneByOrFail({ id: action.priorityId, status: "active" });
      await ticketsService.changePriority(ds, customer, ticket.id, action.priorityId, actor, {}, `Business rule: ${rule.name}`);
      return;
    }
    case "set_severity":
      if (ticket.severityId === action.severityId) return;
      await AppDataSource.getRepository(Severity).findOneByOrFail({ id: action.severityId, status: "active" });
      await ticketsService.changeSeverity(ds, customer, ticket.id, action.severityId, actor, {});
      return;
    case "set_custom_field": {
      const value = await formsService.coerceByCode(action.fieldCode, action.value);
      const current = await loadValues(ds, ticket.id);
      if (JSON.stringify(current[action.fieldCode] ?? null) === JSON.stringify(value)) return;
      await storeValues(ds, ticket.id, { [action.fieldCode]: value }, null);
      await ticketsService.recordEvent(ds, ticket.id, "routing", `${rule.name} set ${action.fieldCode}`, actor, AUDIT_ACTIONS.BUSINESS_RULE_APPLIED);
      await publish(ds, customer.id, "TICKET_UPDATED", ticket.id, {});
      return;
    }
    case "assign": {
      const group = action.supportGroupId ? await resolveSupportGroupById(action.supportGroupId) : null;
      const assignee = action.assigneeId ? await resolveAssignableUser(action.assigneeId) : null;
      // Never move an escalated ticket down a level (§11.5).
      if (group && ticket.escalationLevel > 0 && ticket.supportLevelId) {
        const level = await AppDataSource.getRepository(SupportLevel).findOneBy({ id: ticket.supportLevelId });
        if (level && group.supportLevel.level < level.level) throw new Error("Would move an escalated ticket to a lower support level");
      }
      await ticketsService.applyRouting(ds, customer, ticket.id, { group, assignee, reason: rule.name, notify: true });
      return;
    }
    case "transition":
      if (ticket.statusId === action.statusId) return;
      await ticketsService.changeStatus(ds, customer, ticket.id, action.statusId, SYSTEM_ACTOR, new Set(), {}, { resolutionSummary: rule.name, closureReason: rule.name, reopenReason: rule.name }, { source: "RULE" });
      return;
    case "request_approval": {
      const instance = await ensureInstance(ds, customer.id, ticket);
      const definition = await loadDefinition(instance.workflowVersionId);
      const from = definition.states.find((s) => s.statusId === ticket.statusId);
      const to = definition.states.find((s) => s.statusId === action.statusId);
      const transition = definition.transitions.find((t) => t.isActive && t.fromStateId === from?.id && t.toStateId === to?.id && t.approvalDefinitionId);
      if (!transition) throw new Error("No approval-guarded step leads to that status from here");
      try {
        await approvalsService.request(ds, customer, ticket.id, transition.id, actor);
      } catch (err) {
        if ((err as { code?: string }).code !== "APPROVAL_ALREADY_REQUESTED") throw err;
      }
      return;
    }
    case "notify": {
      let ids: string[] = [];
      if (action.recipient === "assignee" && ticket.assignedTo) ids = [ticket.assignedTo];
      if (action.recipient === "user" && action.userId) ids = [(await AppDataSource.getRepository(User).findOneByOrFail({ id: action.userId, status: "active" })).id];
      if (action.recipient === "group" && ticket.supportGroupId) ids = (await supportGroupsRepository.listMembers(ticket.supportGroupId)).map((m) => m.user.id);
      await notificationService.notifyUsers(ds, customer, ticket, "WORKFLOW_NOTICE", { vendorUserIds: ids }, `${action.title}: ${ticket.ticketNumber}`, action.message, { noticeTitle: action.title, noticeMessage: action.message });
      return;
    }
    case "internal_note":
      await ticketsService.addComment(ds, customer, ticket.id, { comment: action.text, isInternal: true }, actor, {});
      return;
    case "sla":
      if (action.operation === "pause") await slaLifecycleService.pause(ds, ticket, `Rule: ${rule.name}`.slice(0, 255), new Date(), { response: true, resolution: true });
      else await slaLifecycleService.resume(ds, ticket, new Date(), { response: true, resolution: true });
      return;
    case "escalate": {
      // The Phase 2 service owns escalation records and notifications; a ticket already with that group is left alone.
      if (ticket.supportGroupId === action.supportGroupId && ticket.escalationLevel > 0) return;
      await AppDataSource.getRepository(SupportGroup).findOneByOrFail({ id: action.supportGroupId, status: "active" });
      await ticketsService.escalateTicket(ds, customer, ticket.id, action.supportGroupId, `Business rule: ${rule.name}`, actor, {});
      return;
    }
    case "audit":
      await ticketsService.recordEvent(ds, ticket.id, "routing", action.message, actor, AUDIT_ACTIONS.BUSINESS_RULE_APPLIED);
      return;
  }
}

interface ActionResult {
  type: string;
  status: "DONE" | "SKIPPED_CONFLICT" | "FAILED";
  detail?: string;
}

/**
 * Runs the matching rules for one event in a fixed order. The execution row,
 * unique per event and rule, is what makes redelivery safe: finished actions
 * are not repeated. A failed rule is thrown back to the outbox to retry.
 */
export async function runRules(ds: DataSource, customer: Customer, event: DomainEvent): Promise<void> {
  if (event.ruleChain.length >= MAX_CHAIN) {
    logger.warn("Business rules stopped: chain limit reached", { ticketId: event.aggregateId, type: event.type });
    return;
  }
  const now = new Date();
  const rules = (await AppDataSource.getRepository(BusinessRule).find({ where: { triggerEvent: event.type, isActive: true }, order: { priorityOrder: "ASC", id: "ASC" } })).filter(
    (r) => (!r.customerId || r.customerId === customer.id) && (!r.effectiveFrom || r.effectiveFrom <= now) && (!r.effectiveTo || r.effectiveTo >= now),
  );
  if (!rules.length) return;
  const executions = ds.getRepository(RuleExecution);
  const written = new Set<string>();
  const failures: string[] = [];

  for (const rule of rules) {
    const ticket = await ticketsRepository.findById(ds, event.aggregateId);
    if (!ticket) return;
    if (rule.applicationId && rule.applicationId !== ticket.applicationId) continue;
    const previous = await executions.findOneBy({ eventId: event.id, ruleId: rule.id });
    const done = parseJson<ActionResult[]>(previous?.actionsJson) ?? [];
    const actions = parseJson<RuleAction[]>(rule.actionsJson) ?? [];
    if (previous && previous.result !== "FAILED") {
      done.forEach((d, i) => d.status === "DONE" && actions[i] && writes(actions[i]) && written.add(writes(actions[i])!));
      if (previous.result === "SUCCESS" && rule.stopProcessing) break;
      continue;
    }
    const row = previous ?? executions.create({ eventId: event.id, ruleId: rule.id, ruleName: rule.name, ruleVersion: rule.versionNumber, ticketId: ticket.id, triggerEvent: event.type, attempts: 0 });
    row.attempts += 1;
    const save = async (result: RuleExecution["result"], results: ActionResult[], reason: string | null) => {
      Object.assign(row, { result, actionsJson: JSON.stringify(results), failureReason: reason?.slice(0, 500) ?? null });
      await executions.save(row);
    };

    // A rule never runs again on the consequences of its own actions.
    if (event.ruleChain.includes(rule.id)) {
      await save("SKIPPED", [], "Loop prevented: this rule caused the event");
      continue;
    }
    const level = ticket.supportLevelId ? await AppDataSource.getRepository(SupportLevel).findOneBy({ id: ticket.supportLevelId }) : null;
    const facts = { ...ticketFacts(ticket), ...customFacts(await loadValues(ds, ticket.id)), customerId: customer.id, supportLevel: level?.level ?? null, ...event.data };
    const condition = parseJson<Condition>(rule.conditionsJson);
    if (condition && !evaluateCondition(condition, facts)) {
      await save("NOT_MATCHED", [], null);
      continue;
    }

    const results: ActionResult[] = [];
    let failure: string | null = null;
    for (const [i, action] of actions.entries()) {
      const target = writes(action);
      if (done[i]?.status === "DONE") {
        results.push(done[i]);
      } else if (target && written.has(target)) {
        results.push({ type: action.type, status: "SKIPPED_CONFLICT", detail: `An earlier rule already set ${target}` });
        continue;
      } else {
        try {
          await ruleChain.run([...event.ruleChain, rule.id], () => perform(ds, customer, rule, ticket.id, action));
          results.push({ type: action.type, status: "DONE" });
        } catch (err) {
          failure = err instanceof Error ? err.message : String(err);
          results.push({ type: action.type, status: "FAILED", detail: failure });
          break;
        }
      }
      if (target) written.add(target);
    }
    await save(failure ? "FAILED" : "SUCCESS", results, failure);
    if (failure) failures.push(`${rule.name}: ${failure}`);
    if (rule.stopProcessing) break;
  }
  if (failures.length) throw new Error(failures.join("; "));
}

registerConsumer(runRules);
