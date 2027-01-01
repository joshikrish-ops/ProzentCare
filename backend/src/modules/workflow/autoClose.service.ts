import { DataSource, IsNull } from "typeorm";
import { AppDataSource } from "../../database/data-source";
import { tenantConnectionManager } from "../../database/tenant-connection-manager";
import { AutoCloseSetting } from "../../entities/master/AutoCloseSetting";
import { Customer } from "../../entities/master/Customer";
import { Status } from "../../entities/master/Status";
import { SupportTicketIndex } from "../../entities/master/SupportTicketIndex";
import { Ticket } from "../../entities/tenant/Ticket";
import { DueWork } from "../../entities/tenant/DueWork";
import { logger } from "../../config/logger";
import { notificationService } from "../notifications/notification.service";
import { NOTIFICATION_EVENTS } from "../notifications/notifications.types";
import { cancelDueWork, scheduleDueWork } from "./dueWork";

export const AUTO_CLOSE = "AUTO_CLOSE";
const DAY = 86_400_000;

const isResolvedOnly = (status: Status) => status.isResolved && !status.isClosed;

export const autoCloseService = {
  /** The customer's own setting if there is one, else the global one; off when neither exists. */
  async effective(customerId: string): Promise<AutoCloseSetting | null> {
    const repo = AppDataSource.getRepository(AutoCloseSetting);
    const own = await repo.findOneBy({ customerId });
    return own ?? (await repo.findOneBy({ customerId: IsNull() }));
  },

  async list(): Promise<AutoCloseSetting[]> {
    return AppDataSource.getRepository(AutoCloseSetting).find();
  },

  async save(input: { customerId: string | null; enabled: boolean; days: number }, userId: string): Promise<AutoCloseSetting> {
    const repo = AppDataSource.getRepository(AutoCloseSetting);
    const row = (await repo.findOneBy({ customerId: input.customerId ?? IsNull() })) ?? repo.create({ customerId: input.customerId });
    const newlyEnabled = input.enabled && !row.enabled;
    row.enabledAt = input.enabled ? (newlyEnabled ? new Date() : row.enabledAt) : null;
    row.enabled = input.enabled;
    row.days = input.days;
    row.updatedBy = userId;
    const saved = await repo.save(row);
    await autoCloseService.reschedule(input.customerId);
    return saved;
  },

  async removeCustomerSetting(customerId: string): Promise<void> {
    await AppDataSource.getRepository(AutoCloseSetting).delete({ customerId });
    await autoCloseService.reschedule(customerId);
  },

  /**
   * Re-plans countdowns after a setting change. Tickets already Resolved start
   * counting now, not from their original resolution (§9.6). A countdown that
   * a customer reply cancelled stays cancelled.
   */
  async reschedule(customerId: string | null): Promise<void> {
    const customers = await AppDataSource.getRepository(Customer).find({ where: customerId ? { id: customerId } : { status: "active" } });
    const statuses = (await AppDataSource.getRepository(Status).find()).filter(isResolvedOnly).map((s) => s.id);
    for (const customer of customers) {
      try {
        const setting = await autoCloseService.effective(customer.id);
        const ds = await tenantConnectionManager.getConnection(customer);
        const tickets = await AppDataSource.getRepository(SupportTicketIndex).find({ where: statuses.map((statusId) => ({ customerId: customer.id, statusId })) });
        for (const { ticketId } of tickets) {
          const pending = await ds.getRepository(DueWork).findOneBy({ kind: AUTO_CLOSE, subjectId: ticketId, status: "PENDING" });
          const replied = await ds.getRepository("DueWork").countBy({ kind: AUTO_CLOSE, subjectId: ticketId, status: "CANCELLED", lastError: "customer-reply" });
          if (!setting?.enabled) await cancelDueWork(ds, AUTO_CLOSE, ticketId);
          else if (pending) {
            // Only a changed number of days moves the date; saving other settings leaves the countdown alone.
            const dueAt = new Date(pending.createdAt.getTime() + setting.days * DAY);
            if (Math.abs(dueAt.getTime() - pending.dueAt!.getTime()) > 60_000) {
              await cancelDueWork(ds, AUTO_CLOSE, ticketId);
              const ticket = await ds.getRepository(Ticket).findOneBy({ id: ticketId });
              if (ticket) await autoCloseService.schedule(ds, customer, ticket, setting.days);
            }
          } else if (!replied) {
            const ticket = await ds.getRepository(Ticket).findOneBy({ id: ticketId });
            if (ticket) await autoCloseService.schedule(ds, customer, ticket, setting.days);
          }
        }
      } catch (err) {
        logger.error("Auto-close rescheduling failed", { customerId: customer.id, error: err instanceof Error ? err.message : err });
      }
    }
  },

  /** Plans the close and tells the customer the date and how to reopen. */
  async schedule(ds: DataSource, customer: Customer, ticket: Ticket, days: number): Promise<void> {
    const dueAt = new Date(Date.now() + days * DAY);
    await scheduleDueWork(ds, AUTO_CLOSE, ticket.id, dueAt);
    const closeDate = dueAt.toISOString().slice(0, 10);
    await notificationService.notifyUsers(
      ds,
      customer,
      ticket,
      NOTIFICATION_EVENTS.AUTO_CLOSE_SCHEDULED,
      { tenantUserIds: [ticket.createdBy] },
      `Ticket ${ticket.ticketNumber} will close on ${closeDate}`,
      `Ticket ${ticket.ticketNumber} closes automatically on ${closeDate}. Reopen it if the issue is not fixed.`,
      { closeDate },
    );
  },

  /** A customer reply stops the countdown; the marker keeps a later settings change from restarting it. */
  async cancel(ds: DataSource, ticketId: string): Promise<void> {
    await ds.getRepository("DueWork").update({ kind: AUTO_CLOSE, subjectId: ticketId, status: "PENDING" }, { status: "CANCELLED", lastError: "customer-reply" });
  },

  async onStatusChanged(ds: DataSource, customer: Customer, ticket: Ticket, from: Status, to: Status): Promise<void> {
    try {
      if (isResolvedOnly(from) && !isResolvedOnly(to)) await cancelDueWork(ds, AUTO_CLOSE, ticket.id);
      if (!isResolvedOnly(from) && isResolvedOnly(to)) {
        const setting = await autoCloseService.effective(customer.id);
        if (setting?.enabled) await autoCloseService.schedule(ds, customer, ticket, setting.days);
      }
    } catch (err) {
      logger.error("Auto-close scheduling failed", { ticketId: ticket.id, error: err instanceof Error ? err.message : err });
    }
  },
};
