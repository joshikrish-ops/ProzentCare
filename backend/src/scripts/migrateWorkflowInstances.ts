/**
 * PRD Phase 3 §22.15 — give every unfinished ticket a workflow instance at its
 * current status. Idempotent and resumable; prints a reconciliation report.
 *
 *   npx ts-node --transpile-only src/scripts/migrateWorkflowInstances.ts          (report only)
 *   npx ts-node --transpile-only src/scripts/migrateWorkflowInstances.ts --apply
 */
import { AppDataSource } from "../database/data-source";
import { tenantConnectionManager } from "../database/tenant-connection-manager";
import { Customer } from "../entities/master/Customer";
import { Status } from "../entities/master/Status";
import { Ticket } from "../entities/tenant/Ticket";
import { WorkflowInstance } from "../entities/tenant/WorkflowInstance";
import { ensureDefaultWorkflow, loadDefinition } from "../modules/workflow/definition";
import { ensureInstance } from "../modules/workflow/runtime";

async function run() {
  const apply = process.argv.includes("--apply");
  await AppDataSource.initialize();
  try {
    await ensureDefaultWorkflow();
    const closed = new Set((await AppDataSource.getRepository(Status).findBy({ isClosed: true })).map((s) => s.id));
    let failures = 0;
    for (const customer of await AppDataSource.getRepository(Customer).find()) {
      const report = { open: 0, existing: 0, created: 0, unmapped: [] as string[] };
      try {
        const ds = await tenantConnectionManager.getConnection(customer);
        for (const ticket of await ds.getRepository(Ticket).find()) {
          if (closed.has(ticket.statusId)) continue;
          report.open++;
          if (await ds.getRepository(WorkflowInstance).findOneBy({ ticketId: ticket.id })) {
            report.existing++;
            continue;
          }
          if (!apply) continue;
          const instance = await ensureInstance(ds, customer.id, ticket);
          const definition = await loadDefinition(instance.workflowVersionId);
          if (definition.states.some((s) => s.statusId === ticket.statusId)) report.created++;
          else report.unmapped.push(ticket.ticketNumber);
        }
        // eslint-disable-next-line no-console
        console.log(`${customer.code}: ${report.open} unfinished, ${report.existing} already had an instance, ${report.created} created, ${report.unmapped.length} with a status outside their workflow ${report.unmapped.join(", ")}`);
        failures += report.unmapped.length;
      } catch (err) {
        failures++;
        // eslint-disable-next-line no-console
        console.error(`${customer.code}: failed`, err instanceof Error ? err.message : err);
      }
    }
    if (!apply) console.log("Report only. Run again with --apply to create the instances."); // eslint-disable-line no-console
    process.exitCode = failures ? 1 : 0;
  } finally {
    await tenantConnectionManager.closeAll();
    await AppDataSource.destroy();
  }
}

void run();
