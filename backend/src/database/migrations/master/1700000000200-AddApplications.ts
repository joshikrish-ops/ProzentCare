import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from "typeorm";
import { datetimeType, restrictOnDelete } from "../../migration-utils";

/**
 * Adds `applications` and `application_modules` (development plan Sprint
 * 4, PRD §26.4/§36). Follows the same portability rules as InitMaster/
 * AddCustomers (§1.9): app-generated `varchar(36)` ids, `CURRENT_TIMESTAMP`
 * defaults, `datetimeType(queryRunner)` for real date/time columns, and
 * `restrictOnDelete(queryRunner)` for the "block delete while children
 * exist" FK from a module back to its application.
 */
export class AddApplications1700000000200 implements MigrationInterface {
  name = "AddApplications1700000000200";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const ts = datetimeType(queryRunner);
    const restrict = restrictOnDelete(queryRunner);

    await queryRunner.createTable(
      new Table({
        name: "applications",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "name", type: "varchar" },
          { name: "code", type: "varchar", isUnique: true },
          { name: "description", type: "varchar", isNullable: true },
          { name: "version", type: "varchar", isNullable: true },
          { name: "logo", type: "varchar", isNullable: true },
          { name: "status", type: "varchar", default: "'active'" },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
          { name: "updated_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: "application_modules",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "application_id", type: "varchar", length: "36" },
          { name: "name", type: "varchar" },
          { name: "code", type: "varchar" },
          { name: "description", type: "varchar", isNullable: true },
          { name: "status", type: "varchar", default: "'active'" },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
          { name: "updated_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
      }),
    );
    await queryRunner.createIndex(
      "application_modules",
      new TableIndex({ name: "UQ_application_module_code", columnNames: ["application_id", "code"], isUnique: true }),
    );
    await queryRunner.createForeignKey(
      "application_modules",
      new TableForeignKey({
        columnNames: ["application_id"],
        referencedTableName: "applications",
        referencedColumnNames: ["id"],
        onDelete: restrict,
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("application_modules");
    await queryRunner.dropTable("applications");
  }
}
