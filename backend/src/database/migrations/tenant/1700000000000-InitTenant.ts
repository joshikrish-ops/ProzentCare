import { MigrationInterface, QueryRunner, Table } from "typeorm";
import { datetimeType } from "../../migration-utils";

/**
 * Initial tenant-store schema: just `users` (Customer Administrator /
 * Customer User accounts — entities/tenant/TenantUser.ts). Runs once per
 * customer, against that customer's own schema (Postgres/MSSQL) or database
 * (MySQL) — see database/tenant-connection-manager.ts, which is what
 * actually invokes this (via `DataSource.runMigrations()` at provisioning
 * time, not the `migration:run` CLI — there is no single "the tenant
 * database" to point the CLI at).
 *
 * Same portability rules as the master migrations (§1.9): app-generated
 * `varchar(36)` ids, `CURRENT_TIMESTAMP` defaults, `datetimeType(queryRunner)`
 * instead of a hardcoded `"timestamp"` literal.
 */
export class InitTenant1700000000000 implements MigrationInterface {
  name = "InitTenant1700000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const ts = datetimeType(queryRunner);

    await queryRunner.createTable(
      new Table({
        name: "users",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "first_name", type: "varchar" },
          { name: "last_name", type: "varchar" },
          { name: "email", type: "varchar", isUnique: true },
          { name: "phone", type: "varchar", isNullable: true },
          { name: "password_hash", type: "varchar" },
          { name: "role", type: "varchar", default: "'customer_user'" },
          { name: "status", type: "varchar", default: "'active'" },
          { name: "last_login", type: ts, isNullable: true },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
          { name: "updated_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("users");
  }
}
