import { env } from "../../config/env";
import { Severity } from "../../entities/master/Severity";
import { SlaPolicy } from "../../entities/master/SlaPolicy";
import { SupportLevel } from "../../entities/master/SupportLevel";
import { SupportTicketIndex } from "../../entities/master/SupportTicketIndex";
import { DataSource } from "typeorm";
import { AppDataSource } from "../../database/data-source";
import { Customer } from "../../entities/master/Customer";
import { User } from "../../entities/master/User";
import { Priority } from "../../entities/master/Priority";
import { Application } from "../../entities/master/Application";
import { TenantUser } from "../../entities/tenant/TenantUser";
import { Ticket } from "../../entities/tenant/Ticket";
import type { TicketActor } from "../tickets/tickets.service";
import { logger } from "../../config/logger";
import { emailDeliveryService } from "./emailDelivery.service";
import { renderNotificationEmail } from "./notifications.templates";
import { vendorNotificationRepository, tenantNotificationRepository } from "./notification.repository";
import { NOTIFICATION_EVENTS, NotificationEvent } from "./notifications.types";
import { stripCommentHtml } from "../../utils/sanitizeComment";

/**
 * The Sprint 8 notification abstraction (development plan: "notification
 * service + email service abstraction ... so a future channel — Slack/
 * Teams/webhooks, PRD Phase 5 — is an added channel, not a rewrite"). Every
 * `on*` function below does the same two things for one recipient — write
 * an in-app row, send an email — and NEITHER step, nor the function as a
 * whole, ever throws back to its caller: a ticket mutation (assign,
 * comment, status change, ...) must succeed or fail entirely on its own
 * merits, never because a notification couldn't be delivered. This mirrors
 * `supportTicketIndexService.upsert()`'s already-established "best-effort
 * side effect" pattern from Sprint 5/6.
 *
 * Callers (`tickets.service.ts`) pass the tenant `ds` plus whatever they
 * already have in hand (the saved `Ticket`, the `Customer`, an already-
 * resolved assignee `User`); anything not already at the call site
 * (the ticket creator's `TenantUser` row, an assignee looked up only by id,
 * the ticket's `Application` name) is resolved here instead, leniently —
 * "the recipient no longer exists/is inactive" is a reason to skip the
 * notification, never a reason to fail the ticket mutation that triggered
 * it.
 */

const MAX_COMMENT_PREVIEW = 160;

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

async function resolveApplicationName(applicationId: string): Promise<string> {
  const application = await AppDataSource.getRepository(Application).findOne({ where: { id: applicationId } });
  return application?.name ?? "Unknown application";
}

async function resolveTenantRecipient(ds: DataSource, tenantUserId: string): Promise<TenantUser | null> {
  try {
    return await ds.getRepository(TenantUser).findOne({ where: { id: tenantUserId } });
  } catch (err) {
    logger.error("Failed to resolve tenant notification recipient", { tenantUserId, error: err instanceof Error ? err.message : err });
    return null;
  }
}

async function resolveVendorRecipient(userId: string): Promise<User | null> {
  try {
    return await AppDataSource.getRepository(User).findOne({ where: { id: userId } });
  } catch (err) {
    logger.error("Failed to resolve vendor notification recipient", { userId, error: err instanceof Error ? err.message : err });
    return null;
  }
}

async function writeVendorNotification(
  recipientId: string,
  event: NotificationEvent,
  title: string,
  message: string,
  ticket: Ticket,
  customer: Customer,
): Promise<void> {
  try {
    await vendorNotificationRepository.create(AppDataSource, {
      recipientId,
      type: event,
      title,
      message,
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      customerId: customer.id,
      customerName: customer.name,
    });
  } catch (err) {
    logger.error("Failed to write vendor in-app notification", { recipientId, event, ticketId: ticket.id, error: err instanceof Error ? err.message : err });
  }
}

async function writeTenantNotification(ds: DataSource, recipientId: string, event: NotificationEvent, title: string, message: string, ticket: Ticket): Promise<void> {
  try {
    await tenantNotificationRepository.create(ds, {
      recipientId,
      type: event,
      title,
      message,
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
    });
  } catch (err) {
    logger.error("Failed to write tenant in-app notification", { recipientId, event, ticketId: ticket.id, error: err instanceof Error ? err.message : err });
  }
}

async function sendNotificationEmail(channel: "vendor" | "customer", to: string, event: NotificationEvent, vars: Record<string, string>): Promise<void> {
  try {
    const rendered = await renderNotificationEmail(event, vars);
    await emailDeliveryService.enqueue({ channel, to, subject: rendered.subject, html: rendered.html, text: rendered.text });
  } catch (err) {
    logger.error("Failed to render/send notification email", { channel, to, event, error: err instanceof Error ? err.message : err });
  }
}

function remainingTime(dueAt: Date | null): string {
  if (!dueAt) return "not set";
  const minutes = Math.round((dueAt.getTime() - Date.now()) / 60000);
  const size = Math.abs(minutes);
  const text = size >= 60 ? `${Math.floor(size / 60)}h ${size % 60}m` : `${size}m`;
  return minutes < 0 ? `overdue by ${text}` : text;
}

/** The ticket details that SLA and escalation templates may use. A failed lookup never stops the email. */
async function ticketVariables(customer: Customer, ticket: Ticket): Promise<Record<string, string>> {
  const variables: Record<string, string> = {
    applicationName: "",
    priority: "",
    severity: "",
    slaPolicy: "none",
    supportLevel: "not set",
    assignedEngineer: "Unassigned",
    ticketUrl: `${env.CORS_ORIGIN}/admin/tickets/${customer.id}/${ticket.id}`,
  };
  try {
    const [applicationName, priority, severity, indexRow, level, assignee] = await Promise.all([
      resolveApplicationName(ticket.applicationId),
      AppDataSource.getRepository(Priority).findOne({ where: { id: ticket.priorityId } }),
      AppDataSource.getRepository(Severity).findOne({ where: { id: ticket.severityId } }),
      AppDataSource.getRepository(SupportTicketIndex).findOne({ where: { ticketId: ticket.id } }),
      ticket.supportLevelId ? AppDataSource.getRepository(SupportLevel).findOne({ where: { id: ticket.supportLevelId } }) : null,
      ticket.assignedTo ? AppDataSource.getRepository(User).findOne({ where: { id: ticket.assignedTo } }) : null,
    ]);
    variables.applicationName = applicationName;
    variables.priority = priority?.name ?? "";
    variables.severity = severity?.name ?? "";
    if (level) variables.supportLevel = level.name;
    if (assignee) variables.assignedEngineer = `${assignee.firstName} ${assignee.lastName}`;
    if (indexRow?.slaPolicyId) {
      const policy = await AppDataSource.getRepository(SlaPolicy).findOne({ where: { id: indexRow.slaPolicyId } });
      if (policy) variables.slaPolicy = policy.name;
    }
  } catch (err) {
    logger.warn("Could not load every ticket detail for an email", { ticketId: ticket.id, error: err instanceof Error ? err.message : err });
  }
  return variables;
}

export const notificationService = {
  /** PRD US-031 — the ticket's own creator, confirming it was logged. */
  async onTicketCreated(ds: DataSource, customer: Customer, ticket: Ticket, creatorId: string): Promise<void> {
    const creator = await resolveTenantRecipient(ds, creatorId);
    if (!creator) return;

    const applicationName = await resolveApplicationName(ticket.applicationId);
    const title = `Ticket ${ticket.ticketNumber} created`;
    const message = `Your ticket has been created and logged with our support team. Application: ${applicationName}.`;
    await writeTenantNotification(ds, creator.id, NOTIFICATION_EVENTS.TICKET_CREATED, title, message, ticket);
    await sendNotificationEmail("customer", creator.email, NOTIFICATION_EVENTS.TICKET_CREATED, {
      recipientName: `${creator.firstName} ${creator.lastName}`,
      ticketNumber: ticket.ticketNumber,
      applicationName,
      ticketSummary: ticket.summary,
    });
  },

  /** PRD US-032 — the newly (re)assigned support engineer/manager. `assignee` is already resolved by `tickets.service.ts`'s `assignTicket()`, so this never re-queries it. */
  async onTicketAssigned(ds: DataSource, customer: Customer, ticket: Ticket, assignee: User, isReassignment: boolean): Promise<void> {
    const event = isReassignment ? NOTIFICATION_EVENTS.TICKET_REASSIGNED : NOTIFICATION_EVENTS.TICKET_ASSIGNED;
    const applicationName = await resolveApplicationName(ticket.applicationId);
    const title = `Ticket ${ticket.ticketNumber} ${isReassignment ? "reassigned" : "assigned"} to you`;
    const message = `Customer: ${customer.name}. ${ticket.summary}`;
    await writeVendorNotification(assignee.id, event, title, message, ticket, customer);
    await sendNotificationEmail("vendor", assignee.email, event, {
      recipientName: `${assignee.firstName} ${assignee.lastName}`,
      ticketNumber: ticket.ticketNumber,
      customerName: customer.name,
      applicationName,
      ticketSummary: ticket.summary,
    });
  },

  /** PRD §27 "Ticket updated" — the ticket's own creator, for a descriptive-field edit (`updateTicketFields`). */
  async onTicketUpdated(ds: DataSource, customer: Customer, ticket: Ticket): Promise<void> {
    const creator = await resolveTenantRecipient(ds, ticket.createdBy);
    if (!creator) return;

    const applicationName = await resolveApplicationName(ticket.applicationId);
    const title = `Ticket ${ticket.ticketNumber} updated`;
    const message = `Ticket ${ticket.ticketNumber} (${applicationName}) has had its details updated by our support team.`;
    await writeTenantNotification(ds, creator.id, NOTIFICATION_EVENTS.TICKET_UPDATED, title, message, ticket);
    await sendNotificationEmail("customer", creator.email, NOTIFICATION_EVENTS.TICKET_UPDATED, {
      recipientName: `${creator.firstName} ${creator.lastName}`,
      ticketNumber: ticket.ticketNumber,
      applicationName,
    });
  },

  /**
   * PRD §27 "Comment added" — notifies whichever side did NOT write the
   * comment (a customer's public comment notifies the assigned engineer; a
   * support reply notifies the ticket's creator). Internal notes never
   * reach this function at all — `tickets.service.ts`'s call site only
   * invokes it when `!input.isInternal`, the same query-layer boundary
   * `listComments({ includeInternal: false })` already enforces for reads.
   */
  async onCommentAdded(ds: DataSource, customer: Customer, ticket: Ticket, actor: TicketActor, comment: string): Promise<void> {
    // Round-2 gap-fix (Tier 4 #9 "Rich text") — `comment` now arrives as
    // sanitized HTML (bold/lists/links), not plain text; an in-app
    // notification row and an email preview are both plain-text contexts,
    // so strip the markup rather than showing literal "<p>...</p>" to the
    // recipient.
    const preview = truncate(stripCommentHtml(comment), MAX_COMMENT_PREVIEW);

    if (actor.type === "tenant_user") {
      if (!ticket.assignedTo) return; // No one to notify yet — the ticket queue itself surfaces unassigned tickets.
      const assignee = await resolveVendorRecipient(ticket.assignedTo);
      if (!assignee) return;

      const title = `New reply on ticket ${ticket.ticketNumber}`;
      const message = `${actor.name}: ${preview}`;
      await writeVendorNotification(assignee.id, NOTIFICATION_EVENTS.COMMENT_ADDED, title, message, ticket, customer);
      await sendNotificationEmail("vendor", assignee.email, NOTIFICATION_EVENTS.COMMENT_ADDED, {
        recipientName: `${assignee.firstName} ${assignee.lastName}`,
        ticketNumber: ticket.ticketNumber,
        authorName: actor.name,
        commentPreview: preview,
      });
    } else {
      const creator = await resolveTenantRecipient(ds, ticket.createdBy);
      if (!creator) return;

      const title = `New reply on ticket ${ticket.ticketNumber}`;
      const message = `${actor.name}: ${preview}`;
      await writeTenantNotification(ds, creator.id, NOTIFICATION_EVENTS.COMMENT_ADDED, title, message, ticket);
      await sendNotificationEmail("customer", creator.email, NOTIFICATION_EVENTS.COMMENT_ADDED, {
        recipientName: `${creator.firstName} ${creator.lastName}`,
        ticketNumber: ticket.ticketNumber,
        authorName: actor.name,
        commentPreview: preview,
      });
    }
  },

  /**
   * PRD US-033 + §27's "Status changed"/"Resolved"/"Closed"/"Reopened" —
   * `eventType` is exactly the branch `tickets.service.ts`'s `changeStatus()`
   * already computed (never re-derived here, so wording can't drift from
   * `ticket_history`'s own text). Resolved/closed/generic status changes go
   * to the ticket's creator; a reopen goes to the assigned engineer (if any
   * — an unassigned ticket being reopened has no one to notify beyond what
   * the queue itself already shows).
   */
  /** Phase 3 — in-app and email notice to named vendor and customer users about one ticket. Never throws. */
  async notifyUsers(
    ds: DataSource,
    customer: Customer,
    ticket: Ticket,
    event: NotificationEvent,
    recipients: { vendorUserIds?: string[]; tenantUserIds?: string[] },
    title: string,
    message: string,
    variables: Record<string, string> = {},
  ): Promise<void> {
    try {
      for (const id of new Set(recipients.vendorUserIds ?? [])) {
        const user = await resolveVendorRecipient(id);
        if (!user) continue;
        await writeVendorNotification(user.id, event, title, message, ticket, customer);
        await sendNotificationEmail("vendor", user.email, event, { recipientName: `${user.firstName} ${user.lastName}`, ticketNumber: ticket.ticketNumber, ...variables });
      }
      for (const id of new Set(recipients.tenantUserIds ?? [])) {
        const user = await resolveTenantRecipient(ds, id);
        if (!user) continue;
        await writeTenantNotification(ds, user.id, event, title, message, ticket);
        await sendNotificationEmail("customer", user.email, event, { recipientName: `${user.firstName} ${user.lastName}`, ticketNumber: ticket.ticketNumber, ...variables });
      }
    } catch (err) {
      logger.error("Workflow notification failed", { ticketId: ticket.id, event, error: err instanceof Error ? err.message : err });
    }
  },

  async onTicketStatusChanged(
    ds: DataSource,
    customer: Customer,
    ticket: Ticket,
    eventType: "resolved" | "closed" | "reopened" | "status_changed",
    statusName: string,
  ): Promise<void> {
    const applicationName = await resolveApplicationName(ticket.applicationId);

    if (eventType === "reopened") {
      if (!ticket.assignedTo) return;
      const assignee = await resolveVendorRecipient(ticket.assignedTo);
      if (!assignee) return;

      const title = `Ticket ${ticket.ticketNumber} reopened`;
      const message = `Ticket ${ticket.ticketNumber} for ${customer.name} has been reopened and needs another look.`;
      await writeVendorNotification(assignee.id, NOTIFICATION_EVENTS.TICKET_REOPENED, title, message, ticket, customer);
      await sendNotificationEmail("vendor", assignee.email, NOTIFICATION_EVENTS.TICKET_REOPENED, {
        recipientName: `${assignee.firstName} ${assignee.lastName}`,
        ticketNumber: ticket.ticketNumber,
        customerName: customer.name,
      });
      return;
    }

    const creator = await resolveTenantRecipient(ds, ticket.createdBy);
    if (!creator) return;

    const event: NotificationEvent =
      eventType === "resolved" ? NOTIFICATION_EVENTS.TICKET_RESOLVED : eventType === "closed" ? NOTIFICATION_EVENTS.TICKET_CLOSED : NOTIFICATION_EVENTS.TICKET_STATUS_CHANGED;
    const title =
      eventType === "resolved" ? `Ticket ${ticket.ticketNumber} resolved` : eventType === "closed" ? `Ticket ${ticket.ticketNumber} closed` : `Ticket ${ticket.ticketNumber} status changed`;
    const message = `Ticket ${ticket.ticketNumber} is now ${statusName}.`;

    await writeTenantNotification(ds, creator.id, event, title, message, ticket);
    await sendNotificationEmail("customer", creator.email, event, {
      recipientName: `${creator.firstName} ${creator.lastName}`,
      ticketNumber: ticket.ticketNumber,
      applicationName,
      statusName,
    });
  },

  /**
   * Sprint 25 (Automatic Escalation) — unlike every other notification
   * above, the recipient set here isn't "one assignee/creator": a support
   * group can have several members, all of whom should know a ticket just
   * landed on their team, whether a human triggered the escalation (Sprint
   * 24) or an `EscalationRule` fired automatically off an SLA warning/
   * breach. `extraEmails` (from `EscalationRule.notifyEmails`) are raw
   * addresses with no in-app account at all — they get an email only,
   * never a `writeVendorNotification()` row (there's no vendor `User.id`
   * to write one against).
   */
  async onTicketEscalated(
    ds: DataSource,
    customer: Customer,
    ticket: Ticket,
    groupName: string,
    groupMembers: { id: string; email: string; firstName: string; lastName: string }[],
    triggerLabel: string,
    extraEmails: string[],
    reason?: string | null,
    isManual = false,
  ): Promise<void> {
    const event = isManual ? NOTIFICATION_EVENTS.MANUAL_ESCALATION : NOTIFICATION_EVENTS.TICKET_ESCALATED;
    const title = `Ticket ${ticket.ticketNumber} escalated to ${groupName}`;
    const message = `Customer: ${customer.name}. ${ticket.summary}`;
    const details = { ...(await ticketVariables(customer, ticket)), escalationReason: reason ?? "" };

    for (const member of groupMembers) {
      await writeVendorNotification(member.id, event, title, message, ticket, customer);
      await sendNotificationEmail("vendor", member.email, event, {
        recipientName: `${member.firstName} ${member.lastName}`,
        ...details,
        ticketNumber: ticket.ticketNumber,
        customerName: customer.name,
        groupName,
        triggerLabel,
        ticketSummary: ticket.summary,
      });
    }

    for (const email of extraEmails) {
      await sendNotificationEmail("vendor", email, event, {
        recipientName: "there",
        ...details,
        ticketNumber: ticket.ticketNumber,
        customerName: customer.name,
        groupName,
        triggerLabel,
        ticketSummary: ticket.summary,
      });
    }
  },

  /** In-app (and for warnings and breaches, email) notice of an SLA state change to vendor staff. */
  async onSlaEvent(
    customer: Customer,
    ticket: Ticket,
    event: NotificationEvent,
    title: string,
    recipients: User[],
    options: { email: boolean; slaType: string; dueAt: Date | null },
  ): Promise<void> {
    const message = `Customer: ${customer.name}. ${ticket.summary}`;
    const details = options.email ? await ticketVariables(customer, ticket) : {};
    for (const user of recipients) {
      await writeVendorNotification(user.id, event, title, message, ticket, customer);
      if (!options.email) continue;
      await sendNotificationEmail("vendor", user.email, event, {
        recipientName: `${user.firstName} ${user.lastName}`,
        ticketNumber: ticket.ticketNumber,
        customerName: customer.name,
        ...details,
        slaRemainingTime: remainingTime(options.dueAt),
        slaType: options.slaType,
        slaDueTime: options.dueAt ? options.dueAt.toISOString() : "not set",
        ticketSummary: ticket.summary,
      });
    }
  },
};
