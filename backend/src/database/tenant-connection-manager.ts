import { DataSource } from "typeorm";
import { AppError } from "../utils/AppError";

/**
 * Stub — real implementation lands in Sprint 3 (Customer Management) when
 * customer creation starts provisioning tenant stores.
 *
 * Design captured now so Sprint 3 has a fixed contract to build against
 * (development plan §1.1):
 *
 *   - `getConnection(customerId)` resolves and caches a `DataSource` for
 *     that customer, exactly like Prozent's own per-tenant-DataSource
 *     caching, EXCEPT what the connection points at differs by engine:
 *       - Postgres / MSSQL: a schema inside the shared database
 *         (`search_path` / default schema set per connection).
 *       - MySQL: a separate database, because MySQL has no schema
 *         namespace distinct from "database".
 *     That difference must stay entirely inside this file — no other
 *     module should ever branch on `DB_ENGINE`.
 *   - `provisionTenant(customerId)` creates the schema/database, runs the
 *     tenant migrations, and seeds tenant defaults, transactionally with
 *     the master-store customer record that triggers it (Sprint 3,
 *     Customer Management — see development plan, "Sprint 3" section and
 *     open decision §6.3 on consistency model).
 *   - Every tenant-store write that affects the cross-customer support
 *     queue also updates the master-store support ticket index in the
 *     same step (development plan §1.1) — that sync lives in the ticket
 *     module (Sprint 5/6), not here; this class only owns *connections*.
 */
export class TenantConnectionManager {
  private readonly cache = new Map<string, DataSource>();

  async getConnection(_customerId: string): Promise<DataSource> {
    throw AppError.internal(
      "Tenant store provisioning is not implemented yet — lands in Sprint 3 (Customer Management). " +
        "See development plan §1.1 and src/database/tenant-connection-manager.ts.",
    );
  }

  async closeAll(): Promise<void> {
    await Promise.all([...this.cache.values()].map((ds) => (ds.isInitialized ? ds.destroy() : Promise.resolve())));
    this.cache.clear();
  }
}

export const tenantConnectionManager = new TenantConnectionManager();
