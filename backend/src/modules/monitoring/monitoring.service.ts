import { In, IsNull, LessThan, MoreThanOrEqual, Not } from "typeorm";
import { AppDataSource } from "../../database/data-source";
import { tenantConnectionManager } from "../../database/tenant-connection-manager";
import { Customer } from "../../entities/master/Customer";
import { Status } from "../../entities/master/Status";
import { SupportTicketIndex } from "../../entities/master/SupportTicketIndex";
import { ApprovalInstance } from "../../entities/tenant/ApprovalInstance";
import { OutboxEvent } from "../../entities/tenant/OutboxEvent";
import { RuleExecution } from "../../entities/tenant/RuleExecution";
import { Ticket } from "../../entities/tenant/Ticket";
import { WorkflowInstance } from "../../entities/tenant/WorkflowInstance";
import { WorkflowTransitionHistory } from "../../entities/tenant/WorkflowTransitionHistory";
import { AppError } from "../../utils/AppError";
import { parseJson } from "../workflow/conditions";
import { dispatchOutbox, retryFailed } from "../workflow/outbox";

const DAY = 86_400_000;

async function customersFor(customerId?: string): Promise<Customer[]> {
  return AppDataSource.getRepository(Customer).find({ where: customerId ? { id: customerId } : { status: "active" }, order: { name: "ASC" } });
}

async function statusNames(): Promise<Map<string, string>> {
  return new Map((await AppDataSource.getRepository(Status).find()).map((s) => [s.id, s.name]));
}

export const monitoringService = {
  async dashboard(customerId?: string, days = 7) {
    const since = new Date(Date.now() - days * DAY);
    const totals = { activeInstances: 0, awaitingApproval: 0, overdueApprovals: 0, failedExecutions: 0, blockedByValidation: 0, transitions: 0 };
    const durations = new Map<string, { total: number; count: number }>();
    for (const customer of await customersFor(customerId)) {
      const ds = await tenantConnectionManager.getConnection(customer);
      totals.activeInstances += await ds.getRepository(WorkflowInstance).countBy({ instanceStatus: "ACTIVE" });
      totals.awaitingApproval += await ds.getRepository(ApprovalInstance).countBy({ status: "PENDING" });
      totals.overdueApprovals += await ds.getRepository(ApprovalInstance).countBy({ status: "PENDING", dueAt: LessThan(new Date()) });
      totals.failedExecutions += await ds.getRepository(RuleExecution).countBy({ result: "FAILED" });
      const history = await ds.getRepository(WorkflowTransitionHistory).find({ where: { createdAt: MoreThanOrEqual(since) }, order: { createdAt: "ASC" } });
      totals.transitions += history.filter((h) => h.result === "SUCCESS").length;
      totals.blockedByValidation += new Set(history.filter((h) => h.result === "REJECTED").map((h) => h.ticketId)).size;
      // Time in a state is the gap between arriving at it and leaving it.
      const arrived = new Map<string, Date>();
      for (const h of history.filter((x) => x.result === "SUCCESS")) {
        const from = arrived.get(h.ticketId);
        if (from && h.fromStatusId) {
          const d = durations.get(h.fromStatusId) ?? { total: 0, count: 0 };
          durations.set(h.fromStatusId, { total: d.total + (h.createdAt.getTime() - from.getTime()), count: d.count + 1 });
        }
        arrived.set(h.ticketId, h.createdAt);
      }
    }
    const done = await AppDataSource.getRepository(Status).find({ where: [{ isResolved: true }, { isClosed: true }] });
    const unassigned = await AppDataSource.getRepository(SupportTicketIndex).countBy({
      assigneeId: IsNull(),
      statusId: Not(In(done.map((s) => s.id))),
      ...(customerId ? { customerId } : {}),
    });
    const names = await statusNames();
    return {
      ...totals,
      unassigned,
      periodDays: days,
      averageTimeInState: [...durations].map(([id, d]) => ({ status: names.get(id) ?? "Unknown", averageMinutes: Math.round(d.total / d.count / 60_000), samples: d.count })),
    };
  },

  /** Rule executions and undelivered events, newest first. */
  async executions(customerId: string, result?: string) {
    const [customer] = await customersFor(customerId);
    if (!customer) throw AppError.notFound("CUSTOMER_NOT_FOUND", "Customer not found");
    const ds = await tenantConnectionManager.getConnection(customer);
    const rows = await ds.getRepository(RuleExecution).find({ where: result ? { result: result as RuleExecution["result"] } : {}, order: { createdAt: "DESC" }, take: 200 });
    const tickets = rows.length ? await ds.getRepository(Ticket).findBy({ id: In(rows.map((r) => r.ticketId)) }) : [];
    const events = rows.length ? await ds.getRepository(OutboxEvent).findBy({ id: In(rows.map((r) => r.eventId)) }) : [];
    const instances = rows.length ? await ds.getRepository(WorkflowInstance).findBy({ ticketId: In(rows.map((r) => r.ticketId)) }) : [];
    return rows.map(({ actionsJson, ...r }) => {
      const event = events.find((e) => e.id === r.eventId);
      return {
        ...r,
        ticketNumber: tickets.find((t) => t.id === r.ticketId)?.ticketNumber ?? "",
        workflowVersionId: instances.find((i) => i.ticketId === r.ticketId)?.workflowVersionId ?? null,
        actions: parseJson(actionsJson) ?? [],
        retryStatus: r.result !== "FAILED" ? null : event?.status === "FAILED" ? "GAVE_UP" : "WILL_RETRY",
      };
    });
  },

  async retry(customerId: string, executionId: string) {
    const [customer] = await customersFor(customerId);
    if (!customer) throw AppError.notFound("CUSTOMER_NOT_FOUND", "Customer not found");
    const ds = await tenantConnectionManager.getConnection(customer);
    const row = await ds.getRepository(RuleExecution).findOneBy({ id: executionId, result: "FAILED" });
    if (!row) throw AppError.notFound("EXECUTION_NOT_FOUND", "No failed execution with that ID");
    await retryFailed(ds, [row.eventId]);
    await dispatchOutbox(ds, customer);
    return monitoringService.executions(customerId);
  },

  async workflowReport(customerId?: string, days = 30) {
    const since = new Date(Date.now() - days * DAY);
    const names = await statusNames();
    const moves = new Map<string, number>();
    const approvals = new Map<string, number>();
    let decided = 0;
    let decisionTime = 0;
    for (const customer of await customersFor(customerId)) {
      const ds = await tenantConnectionManager.getConnection(customer);
      for (const h of await ds.getRepository(WorkflowTransitionHistory).findBy({ createdAt: MoreThanOrEqual(since), result: "SUCCESS" })) {
        const key = `${names.get(h.fromStatusId ?? "") ?? "Unknown"}|${names.get(h.toStatusId ?? "") ?? "Unknown"}`;
        moves.set(key, (moves.get(key) ?? 0) + 1);
      }
      for (const a of await ds.getRepository(ApprovalInstance).findBy({ createdAt: MoreThanOrEqual(since) })) {
        approvals.set(a.status, (approvals.get(a.status) ?? 0) + 1);
        if (a.completedAt && a.status !== "CANCELLED") {
          decided += 1;
          decisionTime += a.completedAt.getTime() - a.createdAt.getTime();
        }
      }
    }
    return {
      periodDays: days,
      transitions: [...moves].map(([k, count]) => ({ from: k.split("|")[0], to: k.split("|")[1], count })).sort((a, b) => b.count - a.count),
      approvals: { byStatus: Object.fromEntries(approvals), averageMinutesToDecide: decided ? Math.round(decisionTime / decided / 60_000) : null },
    };
  },
};
