import { MigrationInterface, QueryRunner, Table } from "typeorm";
import { datetimeType } from "../../migration-utils";

/**
 * Adds the master-store `customers` table (development plan §1.1, Sprint 3
 * scope). Follows the same portability rules as InitMaster (§1.9):
 * app-generated `varchar(36)` ids, `CURRENT_TIMESTAMP` defaults, and
 * `datetimeType(queryRunner)` instead of a hardcoded `"timestamp"` literal
 * (see database/migration-utils.ts for why MSSQL needs `datetime2`).
 *
 * `tenant_key` and `provisioning_status` are this schema's own additions on
 * top of the PRD's literal `customers` table — see entities/master/
 * Customer.ts for why.
 */
export class AddCustomers1700000000100 implements MigrationInterface {
  name = "AddCustomers1700000000100";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const ts = datetimeType(queryRunner);

    await queryRunner.createTable(
      new Table({
        name: "customers",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "name", type: "varchar" },
          { name: "code", type: "varchar", isUnique: true },
          { name: "address", type: "varchar", isNullable: true },
          { name: "country", type: "varchar", isNullable: true },
          { name: "timezone", type: "varchar", isNullable: true },
          { name: "email", type: "varchar" },
          { name: "phone", type: "varchar", isNullable: true },
          { name: "status", type: "varchar", default: "'active'" },
          { name: "tenant_key", type: "varchar", isUnique: true },
          { name: "provisioning_status", type: "varchar", default: "'pending'" },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
          { name: "updated_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("customers");
  }
}
