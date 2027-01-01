import { logger } from "../../config/logger";
import { AppDataSource } from "../../database/data-source";
import { tenantConnectionManager } from "../../database/tenant-connection-manager";
import { Customer } from "../../entities/master/Customer";
import { Status } from "../../entities/master/Status";
import { ticketsRepository } from "../tickets/tickets.repository";
import { approvalsService } from "../approvals/approvals.service";
import { SYSTEM_ACTOR, ticketsService } from "../tickets/tickets.service";
import { AUTO_CLOSE, autoCloseService } from "./autoClose.service";
import { registerDueWork, runDueWork, scheduleDueWork } from "./dueWork";
import { dispatchOutbox } from "./outbox";

registerDueWork(AUTO_CLOSE, async (ds, customer, work) => {
  const setting = await autoCloseService.effective(customer.id);
  const ticket = await ticketsRepository.findById(ds, work.subjectId);
  if (!setting?.enabled || !ticket) return;
  const statuses = AppDataSource.getRepository(Status);
  const current = await statuses.findOneBy({ id: ticket.statusId });
  const closed = await statuses.findOneBy({ code: "CLOSED" });
  if (!current?.isResolved || current.isClosed || !closed) return;
  // A pending approval holds the ticket open (§9.6).
  if (await approvalsService.hasPending(ds, ticket.id)) {
    await scheduleDueWork(ds, AUTO_CLOSE, ticket.id, new Date(Date.now() + 86_400_000));
    return;
  }
  try {
    await ticketsService.changeStatus(
      ds,
      customer,
      ticket.id,
      closed.id,
      SYSTEM_ACTOR,
      new Set(),
      {},
      { closureReason: `Closed automatically after ${setting.days} days without a reply` },
      { source: "AUTO_CLOSE" },
    );
  } catch (err) {
    // A pending approval or an unpublished transition blocks the close; look again tomorrow.
    logger.info("Auto-close postponed", { ticketId: ticket.id, reason: err instanceof Error ? err.message : err });
    await scheduleDueWork(ds, AUTO_CLOSE, ticket.id, new Date(Date.now() + 86_400_000));
  }
});

/** One pass over every active customer: deliver pending events and run due timers. */
export async function runWorkflowWorkerTick(now: Date = new Date()): Promise<void> {
  const customers = await AppDataSource.getRepository(Customer).find({ where: { status: "active" } });
  for (const customer of customers) {
    try {
      const ds = await tenantConnectionManager.getConnection(customer);
      await runDueWork(ds, customer, now);
      await dispatchOutbox(ds, customer);
    } catch (err) {
      logger.error("Workflow worker failed for customer", { customerId: customer.id, error: err instanceof Error ? err.message : err });
    }
  }
}

let timer: NodeJS.Timeout | null = null;
let busy = false;

export function startWorkflowWorker(intervalMs = 30_000): void {
  if (timer) return;
  timer = setInterval(() => {
    if (busy) return;
    busy = true;
    void runWorkflowWorkerTick().finally(() => {
      busy = false;
    });
  }, intervalMs);
}

export function stopWorkflowWorker(): void {
  if (timer) clearInterval(timer);
  timer = null;
}
