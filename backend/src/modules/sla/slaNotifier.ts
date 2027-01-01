import { publish } from "../workflow/outbox";
import { tenantConnectionManager } from "../../database/tenant-connection-manager";
import { In } from "typeorm";
import { AppDataSource } from "../../database/data-source";
import { Customer } from "../../entities/master/Customer";
import { User } from "../../entities/master/User";
import { Ticket } from "../../entities/tenant/Ticket";
import { supportGroupsRepository } from "../support-groups/support-groups.repository";
import { notificationService } from "../notifications/notification.service";
import { NOTIFICATION_EVENTS, NotificationEvent } from "../notifications/notifications.types";
import { logger } from "../../config/logger";

export type SlaNotice = "started" | "warning" | "critical" | "breach" | "completed" | "paused" | "resumed";

const EVENT_FOR: Record<SlaNotice, NotificationEvent> = {
  started: NOTIFICATION_EVENTS.SLA_STARTED,
  warning: NOTIFICATION_EVENTS.SLA_WARNING,
  critical: NOTIFICATION_EVENTS.SLA_CRITICAL_WARNING,
  breach: NOTIFICATION_EVENTS.SLA_BREACHED,
  completed: NOTIFICATION_EVENTS.SLA_COMPLETED,
  paused: NOTIFICATION_EVENTS.SLA_PAUSED,
  resumed: NOTIFICATION_EVENTS.SLA_RESUMED,
};

const TITLE_FOR: Record<SlaNotice, string> = {
  started: "SLA started",
  warning: "SLA warning",
  critical: "SLA critical warning",
  breach: "SLA breached",
  completed: "SLA completed",
  paused: "SLA paused",
  resumed: "SLA resumed",
};

/** Warnings and breaches are emailed; the routine state changes stay in the app. */
const EMAILED: ReadonlySet<SlaNotice> = new Set(["warning", "critical", "breach"]);

async function managers(): Promise<User[]> {
  return AppDataSource.getRepository(User).find({
    where: { status: "active", role: { name: In(["Support Manager", "Super Administrator"]) } },
    relations: { role: true },
  });
}

/** The assignee and the current support group; managers too for a breach, or when nobody else owns the ticket. */
async function recipientsFor(ticket: Ticket, includeManagers: boolean): Promise<User[]> {
  const found = new Map<string, User>();
  if (ticket.assignedTo) {
    const assignee = await AppDataSource.getRepository(User).findOne({ where: { id: ticket.assignedTo, status: "active" } });
    if (assignee) found.set(assignee.id, assignee);
  }
  if (ticket.supportGroupId) {
    for (const member of await supportGroupsRepository.listMembers(ticket.supportGroupId)) {
      if (member.user.status === "active") found.set(member.user.id, member.user);
    }
  }
  if (includeManagers || found.size === 0) {
    for (const manager of await managers()) found.set(manager.id, manager);
  }
  return [...found.values()];
}

export const slaNotifier = {
  /** Best-effort: a notification problem never disturbs the SLA state change that caused it. */
  async notify(customer: Customer, ticket: Ticket, notice: SlaNotice, detail: { slaType?: string; dueAt?: Date | null } = {}): Promise<void> {
    try {
      const event = { warning: "SLA_WARNING", breach: "SLA_BREACHED", completed: "SLA_COMPLETED" }[notice as string];
      if (event) await publish(await tenantConnectionManager.getConnection(customer), customer.id, event, ticket.id, { slaType: detail.slaType ?? null });
      const recipients = EMAILED.has(notice)
        ? await recipientsFor(ticket, notice === "breach")
        : notice === "started" || ticket.assignedTo
          ? await recipientsFor({ ...ticket, supportGroupId: null } as Ticket, false)
          : [];
      const subject = detail.slaType ? `${TITLE_FOR[notice]} (${detail.slaType})` : TITLE_FOR[notice];
      await notificationService.onSlaEvent(customer, ticket, EVENT_FOR[notice], `${subject}: ${ticket.ticketNumber}`, recipients, {
        email: EMAILED.has(notice),
        slaType: detail.slaType ?? "",
        dueAt: detail.dueAt ?? null,
      });
    } catch (err) {
      logger.error("SLA notification failed", { ticketId: ticket.id, notice, error: err instanceof Error ? err.message : err });
    }
  },

  /** PRD §99 — a ticket that matched no policy is reported to the support managers. */
  async onNoPolicy(customer: Customer, ticket: Ticket): Promise<void> {
    try {
      await notificationService.onSlaEvent(
        customer,
        ticket,
        NOTIFICATION_EVENTS.SLA_NOT_ASSIGNED,
        `No SLA policy applies to ${ticket.ticketNumber}`,
        await managers(),
        { email: false, slaType: "", dueAt: null },
      );
    } catch (err) {
      logger.error("SLA not-assigned notification failed", { ticketId: ticket.id, error: err instanceof Error ? err.message : err });
    }
  },
};
