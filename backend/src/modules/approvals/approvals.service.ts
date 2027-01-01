import { DataSource, In, LessThanOrEqual, MoreThanOrEqual } from "typeorm";
import { logger } from "../../config/logger";
import { AppDataSource } from "../../database/data-source";
import { tenantConnectionManager } from "../../database/tenant-connection-manager";
import { ApprovalDelegation } from "../../entities/master/ApprovalDelegation";
import { ApprovalIndex } from "../../entities/master/ApprovalIndex";
import { ApprovalStep } from "../../entities/master/ApprovalStep";
import { Customer } from "../../entities/master/Customer";
import { SupportGroupMember } from "../../entities/master/SupportGroupMember";
import { User } from "../../entities/master/User";
import { ApprovalAssignment, ApproverKind } from "../../entities/tenant/ApprovalAssignment";
import { ApprovalDecision, DecisionType } from "../../entities/tenant/ApprovalDecision";
import { ApprovalInstance, ApprovalStatus } from "../../entities/tenant/ApprovalInstance";
import { TenantUser } from "../../entities/tenant/TenantUser";
import { Ticket } from "../../entities/tenant/Ticket";
import { AppError } from "../../utils/AppError";
import { AUDIT_ACTIONS } from "../audit/auditLog.types";
import { loadCalendarConfig } from "../business-calendars/calendarConfig";
import { businessHoursCalculator } from "../business-calendars/businessHoursCalculator";
import { notificationService } from "../notifications/notification.service";
import { NOTIFICATION_EVENTS } from "../notifications/notifications.types";
import { SYSTEM_ACTOR, TicketActor, ticketsService } from "../tickets/tickets.service";
import { ticketsRepository } from "../tickets/tickets.repository";
import { loadDefinition } from "../workflow/definition";
import { cancelDueWork, registerDueWork, scheduleDueWork } from "../workflow/dueWork";
import { publish, dispatchOutbox } from "../workflow/outbox";
import { registerTicketHook } from "../workflow/gates";
import { ensureInstance } from "../workflow/runtime";
import { approvalDefinitionsService } from "./approvalDefinitions.service";

const EXPIRY = "APPROVAL_EXPIRY";
const REMINDER = "APPROVAL_REMINDER";
const TICKET = "ticket";

const instances = (ds: DataSource) => ds.getRepository(ApprovalInstance);
const assignments = (ds: DataSource) => ds.getRepository(ApprovalAssignment);
const decisions = (ds: DataSource) => ds.getRepository(ApprovalDecision);
const index = () => AppDataSource.getRepository(ApprovalIndex);

/** Elapsed or business time from now, using the calendar as it is today; the result is stored, so later calendar edits move nothing. */
async function deadline(minutes: number, basis: string, calendarId?: string | null): Promise<Date> {
  const now = new Date();
  if (basis === "business" && calendarId) {
    const calendar = await loadCalendarConfig(calendarId);
    if (calendar) return businessHoursCalculator.addBusinessMinutes(now, minutes, calendar);
  }
  return new Date(now.getTime() + minutes * 60_000);
}

interface Approver {
  id: string;
  name: string;
  kind: ApproverKind;
}

async function approversFor(ds: DataSource, step: ApprovalStep, ticket: Ticket): Promise<Approver[]> {
  if (step.approverType === "customer") {
    const users = await ds.getRepository(TenantUser).find({ where: [{ id: ticket.createdBy, status: "active" }, { role: "customer_admin", status: "active" }] });
    return users.map((u) => ({ id: u.id, name: `${u.firstName} ${u.lastName}`, kind: "tenant" }));
  }
  const userRepo = AppDataSource.getRepository(User);
  let users: User[] = [];
  if (step.approverType === "user") users = await userRepo.find({ where: { id: step.approverId!, status: "active" } });
  if (step.approverType === "role") users = await userRepo.find({ where: { role: { id: step.approverId! }, status: "active" } });
  if (step.approverType === "group") {
    const members = await AppDataSource.getRepository(SupportGroupMember).find({ where: { supportGroup: { id: step.approverId! } }, relations: { user: true } });
    users = members.map((m) => m.user).filter((u) => u.status === "active");
  }
  return users.map((u) => ({ id: u.id, name: `${u.firstName} ${u.lastName}`, kind: "vendor" }));
}

async function delegatedFrom(userId: string): Promise<string[]> {
  const now = new Date();
  const rows = await AppDataSource.getRepository(ApprovalDelegation).find({ where: { toUserId: userId, startsAt: LessThanOrEqual(now), endsAt: MoreThanOrEqual(now) } });
  return rows.map((r) => r.fromUserId);
}

async function notifyStep(ds: DataSource, customer: Customer, ticket: Ticket, approval: ApprovalInstance, event: "APPROVAL_REQUESTED" | "APPROVAL_REMINDER"): Promise<void> {
  const pending = await assignments(ds).findBy({ approvalId: approval.id, stepOrder: approval.currentStep, status: "PENDING" });
  await notificationService.notifyUsers(
    ds,
    customer,
    ticket,
    NOTIFICATION_EVENTS[event],
    {
      vendorUserIds: pending.filter((a) => a.approverKind === "vendor").map((a) => a.approverId),
      tenantUserIds: pending.filter((a) => a.approverKind === "tenant").map((a) => a.approverId),
    },
    `${event === "APPROVAL_REMINDER" ? "Reminder: approval" : "Approval"} needed for ${ticket.ticketNumber}`,
    `${approval.name} is waiting for your decision on ticket ${ticket.ticketNumber}.`,
    { approvalName: approval.name },
  );
}

/** The master-store inbox mirrors the customer's records, which stay authoritative; it is rebuilt from them after every change. */
async function reindex(ds: DataSource, customer: Customer, approval: ApprovalInstance, label: string): Promise<void> {
  try {
    await index().delete({ approvalId: approval.id });
    if (approval.status !== "PENDING") return;
    const pending = await assignments(ds).findBy({ approvalId: approval.id, stepOrder: approval.currentStep, status: "PENDING" });
    for (const a of pending.filter((x) => x.approverKind === "vendor")) {
      await index().save(
        index().create({
          customerId: customer.id,
          approvalId: approval.id,
          subjectType: approval.subjectType,
          subjectId: approval.subjectId,
          subjectLabel: label,
          approverUserId: a.approverId,
          approvalName: approval.name,
          status: "PENDING",
          dueAt: approval.dueAt,
        }),
      );
    }
  } catch (err) {
    logger.error("Approval inbox update failed", { approvalId: approval.id, error: err instanceof Error ? err.message : err });
  }
}

async function finish(ds: DataSource, customer: Customer, approval: ApprovalInstance, status: ApprovalStatus): Promise<void> {
  approval.status = status;
  approval.completedAt = new Date();
  await instances(ds).save(approval);
  await assignments(ds).update({ approvalId: approval.id, status: "PENDING" }, { status: "SKIPPED" });
  await cancelDueWork(ds, EXPIRY, approval.id);
  await cancelDueWork(ds, REMINDER, approval.id);
  await reindex(ds, customer, approval, "");
}

/** Tells the requester the outcome and, where one is configured, moves the ticket by an automatic transition. */
async function afterOutcome(ds: DataSource, customer: Customer, approval: ApprovalInstance): Promise<void> {
  const ticket = await ticketsRepository.findById(ds, approval.subjectId);
  if (!ticket) return;
  const outcome = approval.status.toLowerCase().replace("_", " ");
  await notificationService.notifyUsers(
    ds,
    customer,
    ticket,
    NOTIFICATION_EVENTS.APPROVAL_DECIDED,
    { vendorUserIds: [approval.requestedBy] },
    `Approval ${outcome} for ${ticket.ticketNumber}`,
    `${approval.name} on ticket ${ticket.ticketNumber} is now ${outcome}.`,
    { approvalName: approval.name, decision: outcome },
  );
  await publish(ds, customer.id, approval.status === "APPROVED" ? "APPROVAL_COMPLETED" : "APPROVAL_REJECTED", ticket.id, { approvalId: approval.id, status: approval.status });

  const snapshot = JSON.parse(approval.snapshotJson ?? "{}") as { rejectionStatusId?: string | null; changesStatusId?: string | null };
  let target: string | null | undefined = null;
  if (approval.status === "REJECTED") target = snapshot.rejectionStatusId;
  if (approval.status === "CHANGES_REQUESTED") target = snapshot.changesStatusId;
  if (approval.status === "APPROVED" && approval.transitionId && approval.workflowInstanceId) {
    const instance = await ensureInstance(ds, customer.id, ticket);
    const definition = await loadDefinition(instance.workflowVersionId);
    if (definition.transitions.find((t) => t.id === approval.transitionId)?.isAutomatic) target = approval.toStatusId;
  }
  if (target) {
    try {
      await ticketsService.changeStatus(ds, customer, ticket.id, target, SYSTEM_ACTOR, new Set(), {}, { resolutionSummary: `Approved: ${approval.name}`, closureReason: approval.name }, { source: "APPROVAL" });
    } catch (err) {
      logger.warn("Approval outcome did not move the ticket", { ticketId: ticket.id, reason: err instanceof Error ? err.message : err });
    }
  }
  await dispatchOutbox(ds, customer);
}

export const approvalsService = {
  /** Starts the approval a guarded transition needs. */
  async request(ds: DataSource, customer: Customer, ticketId: string, transitionId: string, actor: TicketActor) {
    const ticket = await ticketsRepository.findById(ds, ticketId);
    if (!ticket) throw AppError.notFound("TICKET_NOT_FOUND", "Ticket not found");
    const instance = await ensureInstance(ds, customer.id, ticket);
    const workflow = await loadDefinition(instance.workflowVersionId);
    const transition = workflow.transitions.find((t) => t.id === transitionId && t.isActive);
    const from = workflow.states.find((s) => s.id === transition?.fromStateId);
    if (!transition || !transition.approvalDefinitionId || from?.statusId !== ticket.statusId) {
      throw AppError.badRequest("APPROVAL_NOT_APPLICABLE", "That step does not need approval from the ticket's current status");
    }
    const open = await instances(ds).findBy({ subjectType: TICKET, subjectId: ticket.id, transitionId });
    if (open.some((a) => a.status === "PENDING" || (a.status === "APPROVED" && !a.consumedAt))) {
      throw AppError.conflict("APPROVAL_ALREADY_REQUESTED", "This approval has already been requested");
    }
    const definition = await approvalDefinitionsService.get(transition.approvalDefinitionId);
    const now = new Date();
    if (!definition.isActive || (definition.effectiveFrom && definition.effectiveFrom > now) || (definition.effectiveTo && definition.effectiveTo < now)) {
      throw AppError.badRequest("APPROVAL_DEFINITION_INACTIVE", "This approval is not currently active");
    }

    const plan: { step: ApprovalStep; approvers: Approver[] }[] = [];
    for (const step of definition.steps) {
      const approvers = (await approversFor(ds, step, ticket)).filter((a) => definition.allowSelfApproval || a.id !== actor.id);
      if (approvers.length < step.minApprovals) {
        throw AppError.badRequest("NOT_ENOUGH_APPROVERS", `"${step.name}" needs ${step.minApprovals} eligible approver(s) and has ${approvers.length}`);
      }
      plan.push({ step, approvers });
    }
    const dueAt = definition.dueMinutes ? await deadline(definition.dueMinutes, definition.calendarBasis, definition.businessCalendarId) : null;
    const to = workflow.states.find((s) => s.id === transition.toStateId)!;

    const approval = await ds.transaction(async (manager) => {
      const created = await manager.getRepository(ApprovalInstance).save(
        manager.getRepository(ApprovalInstance).create({
          subjectType: TICKET,
          subjectId: ticket.id,
          workflowInstanceId: instance.id,
          definitionId: definition.id,
          transitionId,
          fromStatusId: ticket.statusId,
          toStatusId: to.statusId,
          name: definition.name,
          status: "PENDING",
          currentStep: Math.min(...plan.map((p) => p.step.stepOrder)),
          requestedBy: actor.id,
          requestedByName: actor.name,
          // Everything the decision depends on, frozen at the request (§10.2).
          snapshotJson: JSON.stringify({ ...definition, dueAt }),
          dueAt,
        }),
      );
      for (const { step, approvers } of plan) {
        for (const approver of approvers) {
          await manager.getRepository(ApprovalAssignment).save(
            manager.getRepository(ApprovalAssignment).create({
              approvalId: created.id,
              stepOrder: step.stepOrder,
              stepName: step.name,
              approverId: approver.id,
              approverKind: approver.kind,
              approverName: approver.name,
              minApprovals: step.minApprovals,
              status: "PENDING",
            }),
          );
        }
      }
      await publish(manager, customer.id, "APPROVAL_REQUESTED", ticket.id, { approvalId: created.id });
      return created;
    });

    if (dueAt) await scheduleDueWork(ds, EXPIRY, approval.id, dueAt);
    if (definition.reminderMinutes) await scheduleDueWork(ds, REMINDER, approval.id, await deadline(definition.reminderMinutes, definition.calendarBasis, definition.businessCalendarId));
    await reindex(ds, customer, approval, ticket.ticketNumber);
    await ticketsService.recordEvent(ds, ticket.id, "approval", `Approval requested: ${approval.name}`, actor, AUDIT_ACTIONS.APPROVAL_REQUESTED);
    await notifyStep(ds, customer, ticket, approval, "APPROVAL_REQUESTED");
    await dispatchOutbox(ds, customer);
    return approvalsService.get(ds, approval.id);
  },

  async get(ds: DataSource, id: string) {
    const approval = await instances(ds).findOneBy({ id });
    if (!approval) throw AppError.notFound("APPROVAL_NOT_FOUND", "Approval not found");
    const [list, made] = await Promise.all([
      assignments(ds).find({ where: { approvalId: id }, order: { stepOrder: "ASC", approverName: "ASC" } }),
      decisions(ds).find({ where: { approvalId: id }, order: { decidedAt: "ASC" } }),
    ]);
    const { snapshotJson: _snapshot, ...rest } = approval;
    return { ...rest, assignments: list, decisions: made };
  },

  async listForTicket(ds: DataSource, ticketId: string) {
    const rows = await instances(ds).find({ where: { subjectType: TICKET, subjectId: ticketId }, order: { createdAt: "ASC" } });
    return Promise.all(rows.map((r) => approvalsService.get(ds, r.id)));
  },

  /**
   * One immutable decision per approver. Steps with the same order run in
   * parallel; the next order starts only when every step of this one has its
   * quorum.
   */
  async decide(ds: DataSource, customer: Customer, approvalId: string, decision: DecisionType, comment: string | undefined, actor: TicketActor) {
    const approval = await instances(ds).findOneBy({ id: approvalId });
    if (!approval) throw AppError.notFound("APPROVAL_NOT_FOUND", "Approval not found");
    if (approval.status !== "PENDING") throw AppError.conflict("APPROVAL_CLOSED", "This approval is no longer pending");
    const snapshot = JSON.parse(approval.snapshotJson ?? "{}") as { commentRequired?: boolean; allowDelegation?: boolean; allowSelfApproval?: boolean };
    if (snapshot.commentRequired && !comment?.trim()) throw AppError.badRequest("COMMENT_REQUIRED", "A comment is required for this decision");
    if (!snapshot.allowSelfApproval && actor.id === approval.requestedBy) throw AppError.forbidden("SELF_APPROVAL", "You cannot decide your own request");

    const current = await assignments(ds).findBy({ approvalId, stepOrder: approval.currentStep, status: "PENDING" });
    const kind: ApproverKind = actor.type === "tenant_user" ? "tenant" : "vendor";
    let mine = current.find((a) => a.approverId === actor.id && a.approverKind === kind);
    let onBehalfOf: string | null = null;
    if (!mine && kind === "vendor" && snapshot.allowDelegation) {
      const delegators = await delegatedFrom(actor.id);
      mine = current.find((a) => a.approverKind === "vendor" && delegators.includes(a.approverId));
      onBehalfOf = mine?.approverId ?? null;
    }
    if (!mine) throw AppError.forbidden("NOT_AN_APPROVER", "You are not a pending approver for this step");
    const assignment = mine;

    await ds.transaction(async (manager) => {
      // Lock the approval so two decisions cannot both complete a step.
      const locked = await manager.getRepository(ApprovalInstance).findOne({ where: { id: approvalId }, lock: { mode: "pessimistic_write" } });
      if (locked?.status !== "PENDING") throw AppError.conflict("APPROVAL_CLOSED", "This approval is no longer pending");
      const claimed = await manager.getRepository(ApprovalAssignment).findOneBy({ id: assignment.id });
      if (claimed?.status !== "PENDING") throw AppError.conflict("ALREADY_DECIDED", "That approval has already been decided");
      await manager.getRepository(ApprovalDecision).save(
        manager.getRepository(ApprovalDecision).create({ approvalId, assignmentId: assignment.id, decidedBy: actor.id, decidedByName: actor.name, onBehalfOf, decision, comment: comment ?? null }),
      );
      await manager.getRepository(ApprovalAssignment).update(assignment.id, { status: "DECIDED" });
    });
    await ticketsService.recordEvent(ds, approval.subjectId, "approval", `${approval.name}: ${decision.toLowerCase().replace("_", " ")} by ${actor.name}`, actor, AUDIT_ACTIONS.APPROVAL_DECIDED);

    if (decision !== "APPROVED") {
      await finish(ds, customer, approval, decision);
      await afterOutcome(ds, customer, approval);
      return approvalsService.get(ds, approvalId);
    }

    const all = await assignments(ds).findBy({ approvalId });
    const approved = new Set((await decisions(ds).findBy({ approvalId, decision: "APPROVED" })).map((d) => d.assignmentId));
    const stepDone = (order: number) => {
      const names = [...new Set(all.filter((a) => a.stepOrder === order).map((a) => a.stepName))];
      return names.every((name) => {
        const rows = all.filter((a) => a.stepOrder === order && a.stepName === name);
        return rows.filter((a) => approved.has(a.id)).length >= rows[0].minApprovals;
      });
    };

    if (stepDone(approval.currentStep)) {
      await assignments(ds).update({ approvalId, stepOrder: approval.currentStep, status: "PENDING" }, { status: "SKIPPED" });
      const next = [...new Set(all.map((a) => a.stepOrder))].sort((a, b) => a - b).find((order) => order > approval.currentStep);
      if (next === undefined) {
        await finish(ds, customer, approval, "APPROVED");
        await afterOutcome(ds, customer, approval);
      } else {
        approval.currentStep = next;
        await instances(ds).save(approval);
        const ticket = (await ticketsRepository.findById(ds, approval.subjectId))!;
        await reindex(ds, customer, approval, ticket.ticketNumber);
        await notifyStep(ds, customer, ticket, approval, "APPROVAL_REQUESTED");
      }
    } else {
      const ticket = (await ticketsRepository.findById(ds, approval.subjectId))!;
      await reindex(ds, customer, approval, ticket.ticketNumber);
    }
    return approvalsService.get(ds, approvalId);
  },

  /** Hands one of your pending assignments to another vendor user. */
  async delegateAssignment(ds: DataSource, customer: Customer, approvalId: string, toUserId: string, actor: TicketActor) {
    const approval = await instances(ds).findOneBy({ id: approvalId });
    if (!approval) throw AppError.notFound("APPROVAL_NOT_FOUND", "Approval not found");
    if (approval.status !== "PENDING") throw AppError.conflict("APPROVAL_CLOSED", "This approval is no longer pending");
    const snapshot = JSON.parse(approval.snapshotJson ?? "{}") as { allowDelegation?: boolean; allowSelfApproval?: boolean };
    if (!snapshot.allowDelegation) throw AppError.forbidden("DELEGATION_NOT_ALLOWED", "This approval cannot be delegated");
    const all = await assignments(ds).findBy({ approvalId });
    const mine = all.find((a) => a.approverId === actor.id && a.approverKind === "vendor" && a.status === "PENDING");
    if (!mine) throw AppError.forbidden("NOT_AN_APPROVER", "You have nothing pending to delegate");
    const to = await AppDataSource.getRepository(User).findOneBy({ id: toUserId, status: "active" });
    if (!to) throw AppError.badRequest("INVALID_DELEGATE", "Choose an active user");
    if (!snapshot.allowSelfApproval && to.id === approval.requestedBy) throw AppError.badRequest("SELF_APPROVAL", "The requester cannot approve their own request");
    if (all.some((a) => a.approverId === to.id && a.stepOrder === mine.stepOrder)) throw AppError.badRequest("ALREADY_APPROVER", "That user is already an approver on this step");
    const name = `${to.firstName} ${to.lastName}`;
    await assignments(ds).update(mine.id, { approverId: to.id, approverName: `${name} (for ${mine.approverName})` });
    await ticketsService.recordEvent(ds, approval.subjectId, "approval", `${approval.name}: delegated by ${actor.name} to ${name}`, actor, AUDIT_ACTIONS.APPROVAL_DELEGATED);
    const ticket = (await ticketsRepository.findById(ds, approval.subjectId))!;
    await reindex(ds, customer, approval, ticket.ticketNumber);
    await notifyStep(ds, customer, ticket, approval, "APPROVAL_REQUESTED");
    return approvalsService.get(ds, approvalId);
  },

  async cancel(ds: DataSource, customer: Customer, approvalId: string) {
    const approval = await instances(ds).findOneBy({ id: approvalId });
    if (!approval) throw AppError.notFound("APPROVAL_NOT_FOUND", "Approval not found");
    if (approval.status !== "PENDING") throw AppError.conflict("APPROVAL_CLOSED", "This approval is no longer pending");
    await finish(ds, customer, approval, "CANCELLED");
    return approvalsService.get(ds, approvalId);
  },

  /** After a status change: the approval that allowed it is used up, and pending ones for the old status lapse. */
  async onStatusChanged(ds: DataSource, customer: Customer, ticketId: string, fromStatusId: string, toStatusId: string): Promise<void> {
    const rows = await instances(ds).findBy({ subjectType: TICKET, subjectId: ticketId, status: In(["PENDING", "APPROVED"]) });
    for (const approval of rows) {
      if (approval.status === "PENDING" && approval.fromStatusId !== toStatusId) await finish(ds, customer, approval, "CANCELLED");
      if (approval.status === "APPROVED" && !approval.consumedAt && (approval.fromStatusId === fromStatusId || approval.toStatusId === toStatusId)) {
        approval.consumedAt = new Date();
        await instances(ds).save(approval);
      }
    }
  },

  async hasPending(ds: DataSource, ticketId: string): Promise<boolean> {
    return (await instances(ds).countBy({ subjectType: TICKET, subjectId: ticketId, status: "PENDING" })) > 0;
  },

  /** The signed-in vendor user's queue across customers, including what has been delegated to them. */
  async inbox(userId: string) {
    const ids = [userId, ...(await delegatedFrom(userId))];
    const rows = await index().find({ where: { approverUserId: In(ids), status: "PENDING" }, order: { createdAt: "ASC" } });
    const customers = await AppDataSource.getRepository(Customer).findBy({ id: In(rows.map((r) => r.customerId)) });
    const seen = new Set<string>();
    return rows
      .filter((r) => !seen.has(r.approvalId) && seen.add(r.approvalId))
      .map((r) => ({
        approvalId: r.approvalId,
        customerId: r.customerId,
        customerName: customers.find((c) => c.id === r.customerId)?.name ?? "Unknown",
        ticketId: r.subjectId,
        ticketNumber: r.subjectLabel,
        approvalName: r.approvalName,
        dueAt: r.dueAt ?? null,
        delegated: r.approverUserId !== userId,
      }));
  },

  /** Where an approval lives, for the cross-customer `/approvals/:id` routes; only a listed approver can find it. */
  async locate(approvalId: string, userId: string): Promise<{ ds: DataSource; customer: Customer }> {
    const ids = [userId, ...(await delegatedFrom(userId))];
    const row = await index().findOneBy({ approvalId, approverUserId: In(ids) });
    const customer = row && (await AppDataSource.getRepository(Customer).findOneBy({ id: row.customerId }));
    if (!customer) throw AppError.notFound("APPROVAL_NOT_FOUND", "Approval not found in your queue");
    return { customer, ds: await tenantConnectionManager.getConnection(customer) };
  },
};

registerTicketHook(async (ds, customer, ticketId, event, change) => {
  if (event === "STATUS_CHANGED") await approvalsService.onStatusChanged(ds, customer, ticketId, change.fromStatusId!, change.toStatusId!);
});

registerDueWork(REMINDER, async (ds, customer, work) => {
  const approval = await instances(ds).findOneBy({ id: work.subjectId });
  if (approval?.status !== "PENDING") return;
  const ticket = await ticketsRepository.findById(ds, approval.subjectId);
  if (!ticket) return;
  await notifyStep(ds, customer, ticket, approval, "APPROVAL_REMINDER");
  const s = JSON.parse(approval.snapshotJson ?? "{}") as { reminderMinutes?: number; calendarBasis: string; businessCalendarId?: string };
  if (s.reminderMinutes) await scheduleDueWork(ds, REMINDER, approval.id, await deadline(s.reminderMinutes, s.calendarBasis, s.businessCalendarId));
});

// Expiry never approves: it marks the approval expired and then does what was configured.
registerDueWork(EXPIRY, async (ds, customer, work) => {
  const approval = await instances(ds).findOneBy({ id: work.subjectId });
  if (approval?.status !== "PENDING") return;
  const s = JSON.parse(approval.snapshotJson ?? "{}") as { expiryAction: string; escalationUserId?: string | null };
  await finish(ds, customer, approval, s.expiryAction === "REJECT" ? "REJECTED" : "EXPIRED");
  await afterOutcome(ds, customer, approval);
  const ticket = await ticketsRepository.findById(ds, approval.subjectId);
  if (s.expiryAction === "ESCALATE" && s.escalationUserId && ticket) {
    await notificationService.notifyUsers(ds, customer, ticket, NOTIFICATION_EVENTS.WORKFLOW_NOTICE, { vendorUserIds: [s.escalationUserId] }, `Approval expired on ${ticket.ticketNumber}`, `${approval.name} expired without a decision.`, { noticeTitle: "approval expired", noticeMessage: `${approval.name} expired without a decision.` });
  }
});
