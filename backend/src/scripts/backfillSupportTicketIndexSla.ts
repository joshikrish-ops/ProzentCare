import "dotenv/config";
import { MoreThan } from "typeorm";
import { AppDataSource } from "../database/data-source";
import { createTenantDataSource } from "../database/tenant-data-source";
import { Customer } from "../entities/master/Customer";
import { SupportTicketIndex } from "../entities/master/SupportTicketIndex";
import { SlaInstance } from "../entities/tenant/SlaInstance";
import { TicketEscalation } from "../entities/tenant/TicketEscalation";
import { Ticket } from "../entities/tenant/Ticket";
import { env } from "../config/env";

/**
 * One-off reconciliation: copies each ticket's current SLA state and
 * escalation summary from its **tenant** store onto the master-store
 * `support_ticket_index` row that the Ticket Queue, At-Risk queue,
 * dashboards and SLA reports read.
 *
 * Why it exists (Phase 2 development plan, Sprint 23/26 "known gap"): the
 * four `sla_*` columns (Sprint 23) and `escalation_level` /
 * `last_escalated_at` (Sprint 26) were added by migration without a
 * backfill, and are normally filled in as a side effect of the next SLA
 * lifecycle/worker event or escalation for that ticket. A ticket that
 * predates those migrations and has no further event keeps NULL/0 there —
 * so it shows "No SLA" in the queue and is invisible to the SLA reports
 * and dashboards. This script fills that gap in one pass.
 *
 * What it reads (per provisioned customer, tenant store):
 *   - the latest `sla_instances` row per ticket (highest `cycle_number`,
 *     same rule as `slaInstanceRepository.findLatestForTicket`) ->
 *     `sla_response_state`, `sla_resolution_state`, `sla_response_due_at`,
 *     `sla_resolution_due_at`
 *   - `tickets.escalation_level` and the newest `ticket_escalations.
 *     triggered_at` -> `escalation_level`, `last_escalated_at`
 * What it writes: only those six columns on `support_ticket_index`, and
 * only where the value actually differs. It never creates an index row (a
 * ticket missing from the index entirely needs a different reconciliation)
 * and never touches tenant data, `sla_instance_index`, or any other column.
 * A ticket that has no SLA instance is left alone (NULL stays NULL).
 *
 * Idempotent and safe to re-run. **Dry-run by default**: nothing is written
 * unless `--apply` is passed.
 *
 * Usage:
 *   npx ts-node --transpile-only src/scripts/backfillSupportTicketIndexSla.ts <customerCode>          (dry run)
 *   npx ts-node --transpile-only src/scripts/backfillSupportTicketIndexSla.ts --all                   (dry run)
 *   npx ts-node --transpile-only src/scripts/backfillSupportTicketIndexSla.ts --all --apply           (writes)
 *
 * `<customerCode>` is `customers.code` (as shown in the Customers list).
 * Customers whose `provisioningStatus` is not "provisioned" are skipped,
 * same as `runTenantMigrations.ts`. Run tenant migrations first
 * (`runTenantMigrations.ts --all`) so every tenant has the SLA tables.
 */

interface Counters {
  tickets: number;
  updated: number;
  unchanged: number;
  missingFromIndex: number;
}

function sameDate(a: Date | null | undefined, b: Date | null | undefined): boolean {
  const x = a ? new Date(a).getTime() : null;
  const y = b ? new Date(b).getTime() : null;
  return x === y;
}

async function backfillOneCustomer(customer: Customer, apply: boolean): Promise<Counters> {
  const counters: Counters = { tickets: 0, updated: 0, unchanged: 0, missingFromIndex: 0 };
  console.log(`\n--- ${customer.code} (tenantKey=${customer.tenantKey}) ---`);

  if (customer.provisioningStatus !== "provisioned") {
    console.log(`Skipped: provisioningStatus is "${customer.provisioningStatus}", not "provisioned".`);
    return counters;
  }

  const tenantDs = createTenantDataSource({ tenantKey: customer.tenantKey });
  try {
    await tenantDs.initialize();

    // Latest SLA cycle per ticket. `loadRelationIds` turns the `ticket`
    // relation into the plain ticket id, so no join/extra query per row.
    const instances = await tenantDs.getRepository(SlaInstance).find({ loadRelationIds: true });
    const latestByTicket = new Map<string, SlaInstance>();
    for (const inst of instances) {
      const ticketId = inst.ticket as unknown as string;
      const current = latestByTicket.get(ticketId);
      if (!current || inst.cycleNumber > current.cycleNumber) latestByTicket.set(ticketId, inst);
    }

    // Escalation summary: current level + newest escalation timestamp.
    const escalatedTickets = await tenantDs
      .getRepository(Ticket)
      .find({ where: { escalationLevel: MoreThan(0) }, select: { id: true, escalationLevel: true } });
    const levelByTicket = new Map<string, number>(escalatedTickets.map((t) => [t.id, t.escalationLevel]));
    const escalations = await tenantDs.getRepository(TicketEscalation).find({ loadRelationIds: true });
    const lastEscalatedByTicket = new Map<string, Date>();
    for (const esc of escalations) {
      const ticketId = esc.ticket as unknown as string;
      const at = new Date(esc.triggeredAt);
      const current = lastEscalatedByTicket.get(ticketId);
      if (!current || at.getTime() > current.getTime()) lastEscalatedByTicket.set(ticketId, at);
    }

    const touched = new Set<string>([...latestByTicket.keys(), ...levelByTicket.keys(), ...lastEscalatedByTicket.keys()]);
    const indexRepo = AppDataSource.getRepository(SupportTicketIndex);
    const indexRows = await indexRepo.find({ where: { customerId: customer.id } });
    const indexByTicket = new Map(indexRows.map((r) => [r.ticketId, r]));

    for (const ticketId of touched) {
      counters.tickets++;
      const row = indexByTicket.get(ticketId);
      if (!row) {
        counters.missingFromIndex++;
        console.log(`  ! ticket ${ticketId}: no support_ticket_index row (not touched)`);
        continue;
      }

      const changes: Partial<SupportTicketIndex> = {};
      const inst = latestByTicket.get(ticketId);
      if (inst) {
        if (row.slaResponseState !== inst.responseState) changes.slaResponseState = inst.responseState;
        if (row.slaResolutionState !== inst.resolutionState) changes.slaResolutionState = inst.resolutionState;
        if (!sameDate(row.slaResponseDueAt, inst.responseDueAt)) changes.slaResponseDueAt = inst.responseDueAt ?? null;
        if (!sameDate(row.slaResolutionDueAt, inst.resolutionDueAt)) changes.slaResolutionDueAt = inst.resolutionDueAt ?? null;
      }
      const level = levelByTicket.get(ticketId);
      if (level !== undefined && row.escalationLevel !== level) changes.escalationLevel = level;
      const lastEsc = lastEscalatedByTicket.get(ticketId);
      if (lastEsc && !sameDate(row.lastEscalatedAt, lastEsc)) changes.lastEscalatedAt = lastEsc;

      const fields = Object.keys(changes);
      if (fields.length === 0) {
        counters.unchanged++;
        continue;
      }
      counters.updated++;
      console.log(`  ${apply ? "updated" : "would update"} ${row.ticketNumber}: ${fields.join(", ")}`);
      if (apply) await indexRepo.update({ ticketId }, changes);
    }
  } finally {
    if (tenantDs.isInitialized) await tenantDs.destroy();
  }

  console.log(
    `Result: ${counters.tickets} ticket(s) examined, ${counters.updated} ${apply ? "updated" : "would be updated"}, ` +
      `${counters.unchanged} already correct, ${counters.missingFromIndex} missing from the index.`,
  );
  return counters;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const target = args.find((a) => a !== "--apply");
  if (!target) {
    console.error(
      "Usage: npx ts-node --transpile-only src/scripts/backfillSupportTicketIndexSla.ts <customerCode> | --all [--apply]",
    );
    process.exit(1);
  }

  console.log("--- Connection ---");
  console.log({ DB_ENGINE: env.DB_ENGINE, DB_HOST: env.DB_HOST, DB_PORT: env.DB_PORT, DB_DATABASE: env.DB_DATABASE });
  console.log(apply ? "Mode: APPLY (writing changes)" : "Mode: DRY RUN (no changes; add --apply to write)");

  await AppDataSource.initialize();
  try {
    const customerRepo = AppDataSource.getRepository(Customer);
    let customers: Customer[];
    if (target === "--all") {
      customers = await customerRepo.find();
      if (customers.length === 0) {
        console.log("No customers found in the master store.");
        return;
      }
    } else {
      const customer = await customerRepo.findOne({ where: { code: target } });
      if (!customer) {
        console.error(`No customer found with code "${target}".`);
        process.exit(1);
      }
      customers = [customer];
    }

    const total: Counters = { tickets: 0, updated: 0, unchanged: 0, missingFromIndex: 0 };
    for (const customer of customers) {
      // One failing tenant must not stop the rest of an --all run.
      try {
        const c = await backfillOneCustomer(customer, apply);
        total.tickets += c.tickets;
        total.updated += c.updated;
        total.unchanged += c.unchanged;
        total.missingFromIndex += c.missingFromIndex;
      } catch (err) {
        console.error(`  ${customer.code}: FAILED — ${err instanceof Error ? err.message : err}`);
      }
    }
    console.log(
      `\n=== Total: ${total.tickets} ticket(s) examined, ${total.updated} ${apply ? "updated" : "would be updated"}, ` +
        `${total.unchanged} already correct, ${total.missingFromIndex} missing from the index ===`,
    );
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((err) => {
  console.error("Backfill failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
