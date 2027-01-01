import { IsNull, Not } from "typeorm";
import { Ticket } from "../entities/tenant/Ticket";
import { SupportTicketIndex } from "../entities/master/SupportTicketIndex";
import "dotenv/config";
import { AppDataSource } from "../database/data-source";
import { createTenantDataSource } from "../database/tenant-data-source";
import { Customer } from "../entities/master/Customer";
import { env } from "../config/env";

/**
 * Runs pending **tenant** migrations against an already-provisioned
 * customer's existing schema/database.
 *
 * `npm run migration:run` only ever touches the master DataSource
 * (`database/data-source.ts`'s `migrations/master/*` glob) — it has no
 * knowledge of tenant stores at all. And `TenantConnectionManager` only
 * calls `runMigrations()` once, inside `provisionTenant()`, at the moment a
 * *new* customer is created (see tenant-connection-manager.ts). Connecting
 * to an existing, already-provisioned tenant via `getConnection()` never
 * re-checks for migrations that were added after that tenant was
 * provisioned — there was no CLI to catch such a tenant up until this
 * script. A brand-new customer doesn't need this at all: provisioning
 * already runs every tenant migration that exists at that moment.
 *
 * Usage:
 *   npx ts-node --transpile-only src/scripts/runTenantMigrations.ts <customerCode>
 *   npx ts-node --transpile-only src/scripts/runTenantMigrations.ts --all
 *
 * `<customerCode>` is the `customers.code` value (not the id, not the
 * tenantKey) — the same code shown in the Customers list UI. `--all` runs
 * against every customer currently `provisioningStatus: "provisioned"`,
 * skipping "pending"/"failed" rows (a "pending" row has no schema/database
 * to migrate yet; a "failed" row's schema/database may not exist, or may
 * exist but be incomplete — either way it needs the same manual look
 * customers.service.ts's doc comments already call for, not a blind
 * migration run).
 *
 * Idempotent and safe to re-run: TypeORM's `runMigrations()` only applies
 * migrations not already recorded in that tenant's own `migrations` table,
 * exactly like the master `npm run migration:run` does for the master
 * store. Never edits any master-store row (`customers` included) — this
 * only touches the tenant schema/database itself.
 */
async function migrateOneTenant(customer: Customer): Promise<void> {
  console.log(`\n--- ${customer.code} (tenantKey=${customer.tenantKey}) ---`);

  if (customer.provisioningStatus !== "provisioned") {
    console.log(`Skipped: provisioningStatus is "${customer.provisioningStatus}", not "provisioned".`);
    return;
  }

  const tenantDataSource = createTenantDataSource({ tenantKey: customer.tenantKey });
  try {
    await tenantDataSource.initialize();
    const applied = await tenantDataSource.runMigrations();
    if (applied.length === 0) {
      console.log("No pending tenant migrations.");
    } else {
      console.log(`Applied ${applied.length} migration(s):`);
      for (const migration of applied) console.log(`  - ${migration.name}`);
    }

    // The queue's Category filter reads the master index, which predates that column.
    const categorised = await tenantDataSource.getRepository(Ticket).find({ where: { categoryId: Not(IsNull()) }, select: ["id", "categoryId"] });
    for (const ticket of categorised) {
      await AppDataSource.getRepository(SupportTicketIndex).update({ ticketId: ticket.id }, { categoryId: ticket.categoryId });
    }
    // eslint-disable-next-line no-console
    if (categorised.length) console.log(`Synced category for ${categorised.length} ticket(s) into the queue index.`);
  } finally {
    if (tenantDataSource.isInitialized) await tenantDataSource.destroy();
  }
}

async function main(): Promise<void> {
  const arg = process.argv[2];
  if (!arg) {
    console.error("Usage: npx ts-node --transpile-only src/scripts/runTenantMigrations.ts <customerCode> | --all");
    process.exit(1);
  }

  console.log("--- Connection ---");
  console.log({ DB_ENGINE: env.DB_ENGINE, DB_HOST: env.DB_HOST, DB_PORT: env.DB_PORT, DB_DATABASE: env.DB_DATABASE });

  await AppDataSource.initialize();
  try {
    const customerRepo = AppDataSource.getRepository(Customer);

    if (arg === "--all") {
      const customers = await customerRepo.find();
      if (customers.length === 0) {
        console.log("No customers found in the master store.");
        return;
      }
      for (const customer of customers) {
        await migrateOneTenant(customer);
      }
    } else {
      const customer = await customerRepo.findOne({ where: { code: arg } });
      if (!customer) {
        console.error(`No customer found with code "${arg}".`);
        process.exit(1);
      }
      await migrateOneTenant(customer);
    }
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((err) => {
  console.error("Tenant migration run failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
