import { DataSource, In, IsNull, Not } from "typeorm";
import { AppDataSource } from "../../database/data-source";
import { BusinessCalendar } from "../../entities/master/BusinessCalendar";
import { Customer } from "../../entities/master/Customer";
import { RoutingRule } from "../../entities/master/RoutingRule";
import { RoutingSetting } from "../../entities/master/RoutingSetting";
import { Status } from "../../entities/master/Status";
import { SupportGroup } from "../../entities/master/SupportGroup";
import { SupportGroupMember } from "../../entities/master/SupportGroupMember";
import { SupportLevel } from "../../entities/master/SupportLevel";
import { SupportTicketIndex } from "../../entities/master/SupportTicketIndex";
import { User } from "../../entities/master/User";
import { Ticket } from "../../entities/tenant/Ticket";
import { AppError } from "../../utils/AppError";
import { loadCalendarConfig } from "../business-calendars/calendarConfig";
import { businessHoursCalculator } from "../business-calendars/businessHoursCalculator";
import { notificationService } from "../notifications/notification.service";
import { ASSIGNABLE_ROLE_NAMES } from "../tickets/referenceLookup";
import { ticketsRepository } from "../tickets/tickets.repository";
import { ticketsService } from "../tickets/tickets.service";
import { Condition, evaluateCondition, parseJson, ticketFacts } from "../workflow/conditions";
import { registerTicketHook, TicketEvent } from "../workflow/gates";
import type { RuleInput } from "./routing.validation";

const rules = () => AppDataSource.getRepository(RoutingRule);
const settings = () => AppDataSource.getRepository(RoutingSetting);
const assignable = (user: User | null): user is User => !!user && user.status === "active" && ASSIGNABLE_ROLE_NAMES.has(user.role.name);

async function facts(customer: Customer, ticket: Ticket, calendarId: string | null | undefined): Promise<Record<string, unknown>> {
  const level = ticket.supportLevelId ? await AppDataSource.getRepository(SupportLevel).findOneBy({ id: ticket.supportLevelId }) : null;
  const calendar = calendarId ? await loadCalendarConfig(calendarId) : null;
  return {
    ...ticketFacts(ticket),
    customerId: customer.id,
    supportLevel: level?.level ?? null,
    withinBusinessHours: calendar ? businessHoursCalculator.isWithinBusinessHours(new Date(), calendar) : null,
  };
}

async function leastLoaded(candidates: User[]): Promise<User | null> {
  if (!candidates.length) return null;
  const done = await AppDataSource.getRepository(Status).find({ where: [{ isResolved: true }, { isClosed: true }] });
  const load = await Promise.all(
    candidates.map(async (user) => ({
      user,
      open: await AppDataSource.getRepository(SupportTicketIndex).countBy({ assigneeId: user.id, statusId: Not(In(done.map((s) => s.id))) }),
    })),
  );
  return load.sort((a, b) => a.open - b.open || a.user.id.localeCompare(b.user.id))[0].user;
}

async function membersOf(groupId: string): Promise<User[]> {
  const members = await AppDataSource.getRepository(SupportGroupMember).find({ where: { supportGroup: { id: groupId } }, relations: { user: true } });
  return members.map((m) => m.user).filter(assignable);
}

/** What a rule would do for this ticket, or null when it has no eligible target. */
async function target(rule: RoutingRule, ticket: Ticket): Promise<{ group: SupportGroup | null; assignee: User | null } | null> {
  const groupRepo = AppDataSource.getRepository(SupportGroup);
  const groupId = rule.supportGroupId ?? ticket.supportGroupId;
  const group = groupId ? await groupRepo.findOne({ where: { id: groupId }, relations: { supportLevel: true } }) : null;
  if (rule.supportGroupId && group?.status !== "active") return null;

  // Never move an escalated ticket to a lower support level (§11.5).
  if (rule.supportGroupId && group && ticket.escalationLevel > 0 && ticket.supportLevelId) {
    const current = await AppDataSource.getRepository(SupportLevel).findOneBy({ id: ticket.supportLevelId });
    if (current && group.supportLevel.level < current.level) return null;
  }

  if (rule.strategy === "specific") {
    const user = await AppDataSource.getRepository(User).findOneBy({ id: rule.assigneeId! });
    if (!assignable(user)) return null;
    if (rule.supportGroupId && !(await membersOf(rule.supportGroupId)).some((m) => m.id === user.id)) return null;
    return { group, assignee: user };
  }
  if (rule.strategy === "least_loaded") {
    const user = group ? await leastLoaded(await membersOf(group.id)) : null;
    return user ? { group, assignee: user } : null;
  }
  return group ? { group, assignee: null } : null;
}

/** No eligible target: put it in the configured queue and tell the manager. */
async function fallback(ds: DataSource, customer: Customer, ticket: Ticket, why: string): Promise<void> {
  const setting = (await settings().find())[0];
  if (!setting) return;
  if (setting.fallbackGroupId && !ticket.supportGroupId) {
    const group = await AppDataSource.getRepository(SupportGroup).findOne({ where: { id: setting.fallbackGroupId, status: "active" }, relations: { supportLevel: true } });
    if (group) await ticketsService.applyRouting(ds, customer, ticket.id, { group, assignee: null, reason: why, notify: false });
  }
  if (setting.managerUserId) {
    await notificationService.notifyUsers(
      ds,
      customer,
      ticket,
      "WORKFLOW_NOTICE",
      { vendorUserIds: [setting.managerUserId] },
      `${ticket.ticketNumber} needs manual assignment`,
      `${why}. Ticket ${ticket.ticketNumber} is waiting to be assigned.`,
      { noticeTitle: "manual assignment needed", noticeMessage: why },
    );
  }
}

export async function routeTicket(ds: DataSource, customer: Customer, ticketId: string, event: TicketEvent): Promise<void> {
  const now = new Date();
  const candidates = (await rules().find({ where: { isActive: true }, order: { priorityOrder: "ASC", createdAt: "ASC" } })).filter(
    (r) => (r.triggerEvents ?? "TICKET_CREATED").split(",").includes(event) && (!r.effectiveFrom || r.effectiveFrom <= now) && (!r.effectiveTo || r.effectiveTo >= now),
  );
  let matched = false;
  for (const rule of candidates) {
    const ticket = await ticketsRepository.findById(ds, ticketId);
    if (!ticket) return;
    const condition = parseJson<Condition>(rule.conditionsJson);
    if (condition && !evaluateCondition(condition, await facts(customer, ticket, rule.businessCalendarId))) continue;
    matched = true;
    const result = await target(rule, ticket);
    if (result) await ticketsService.applyRouting(ds, customer, ticket.id, { ...result, reason: rule.routingReason || rule.name, notify: rule.notify });
    else await fallback(ds, customer, ticket, `Routing rule "${rule.name}" has no eligible target`);
    if (rule.stopProcessing) break;
  }
  // "Request manual assignment" applies to new tickets, and only once rules exist at all.
  if (!matched && event === "TICKET_CREATED" && (await rules().countBy({ isActive: true }))) {
    const ticket = await ticketsRepository.findById(ds, ticketId);
    if (ticket && !ticket.assignedTo) await fallback(ds, customer, ticket, "No routing rule matched");
  }
}

registerTicketHook((ds, customer, ticketId, event) => routeTicket(ds, customer, ticketId, event));

async function check(input: RuleInput, id: string | null): Promise<void> {
  if (input.strategy === "specific" && !input.assigneeId) throw AppError.badRequest("ASSIGNEE_REQUIRED", "Choose who the ticket is assigned to");
  if (input.assigneeId && !assignable(await AppDataSource.getRepository(User).findOneBy({ id: input.assigneeId }))) {
    throw AppError.badRequest("INVALID_ASSIGNEE", "Selected user is not an active support user");
  }
  if (input.supportGroupId && !(await AppDataSource.getRepository(SupportGroup).findOneBy({ id: input.supportGroupId, status: "active" }))) {
    throw AppError.badRequest("INVALID_SUPPORT_GROUP", "Selected support group is not valid");
  }
  if (input.businessCalendarId && !(await AppDataSource.getRepository(BusinessCalendar).findOneBy({ id: input.businessCalendarId }))) {
    throw AppError.badRequest("INVALID_CALENDAR", "Selected business calendar is not valid");
  }
  if (!input.isActive) return;
  const others = await rules().findBy({ isActive: true, priorityOrder: input.priorityOrder, ...(id ? { id: Not(id) } : {}) });
  const mine = JSON.stringify(input.conditions ?? null);
  const clash = others.find((r) => JSON.stringify(parseJson(r.conditionsJson)) === mine);
  if (clash) throw AppError.conflict("ROUTING_RULE_CONFLICT", `"${clash.name}" has the same order and conditions`);
}

const view = (rule: RoutingRule) => {
  const { conditionsJson, triggerEvents, ...rest } = rule;
  return { ...rest, conditions: parseJson<Condition>(conditionsJson), triggerEvents: (triggerEvents ?? "TICKET_CREATED").split(",") };
};

export const routingService = {
  async list() {
    return (await rules().find({ order: { priorityOrder: "ASC", createdAt: "ASC" } })).map(view);
  },

  async save(id: string | null, input: RuleInput) {
    const existing = id ? await rules().findOneBy({ id }) : null;
    if (id && !existing) throw AppError.notFound("ROUTING_RULE_NOT_FOUND", "Routing rule not found");
    await check(input, id);
    const { conditions, triggerEvents, ...fields } = input;
    const saved = await rules().save(
      rules().create({ ...(existing ?? {}), ...fields, conditionsJson: conditions ? JSON.stringify(conditions) : null, triggerEvents: triggerEvents.join(",") }),
    );
    return view(saved);
  },

  async remove(id: string): Promise<void> {
    await rules().delete({ id });
  },

  async getSettings() {
    const row = (await settings().find())[0];
    return { fallbackGroupId: row?.fallbackGroupId ?? null, managerUserId: row?.managerUserId ?? null };
  },

  async saveSettings(input: { fallbackGroupId: string | null; managerUserId: string | null }) {
    const row = (await settings().findOne({ where: { id: Not(IsNull()) } })) ?? settings().create({});
    await settings().save(Object.assign(row, input));
    return routingService.getSettings();
  },
};
