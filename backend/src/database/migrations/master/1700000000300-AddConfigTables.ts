import { MigrationInterface, QueryRunner, Table, TableForeignKey } from "typeorm";
import { booleanDefault, booleanType, datetimeType } from "../../migration-utils";

/**
 * Adds the five configurable reference-data tables from PRD §26.5/§36:
 * `ticket_types`, `categories`, `priorities`, `severities`, `statuses`.
 * These are the tables the development plan's Sprint 4 note suggests
 * treating as "structurally near-identical" — see
 * `src/modules/config/referenceData.ts` for the shared factory built on
 * top of them. `categories.application_id` uses `onDelete: "SET NULL"`,
 * which (unlike `RESTRICT`) is standard across all three engines and needs
 * no `restrictOnDelete()` helper — see entities/master/Category.ts for why
 * there's no DB-level unique constraint alongside it.
 */
export class AddConfigTables1700000000300 implements MigrationInterface {
  name = "AddConfigTables1700000000300";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const ts = datetimeType(queryRunner);
    const bool = booleanType(queryRunner);

    await queryRunner.createTable(
      new Table({
        name: "ticket_types",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "name", type: "varchar", isUnique: true },
          { name: "description", type: "varchar", isNullable: true },
          { name: "status", type: "varchar", default: "'active'" },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
          { name: "updated_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: "categories",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "application_id", type: "varchar", length: "36", isNullable: true },
          { name: "name", type: "varchar" },
          { name: "description", type: "varchar", isNullable: true },
          { name: "status", type: "varchar", default: "'active'" },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
          { name: "updated_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
      }),
    );
    await queryRunner.createForeignKey(
      "categories",
      new TableForeignKey({
        columnNames: ["application_id"],
        referencedTableName: "applications",
        referencedColumnNames: ["id"],
        onDelete: "SET NULL",
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: "priorities",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "name", type: "varchar" },
          { name: "code", type: "varchar", isUnique: true },
          { name: "description", type: "varchar", isNullable: true },
          { name: "level", type: "int" },
          { name: "status", type: "varchar", default: "'active'" },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
          { name: "updated_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: "severities",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "name", type: "varchar" },
          { name: "code", type: "varchar", isUnique: true },
          { name: "description", type: "varchar", isNullable: true },
          { name: "level", type: "int" },
          { name: "status", type: "varchar", default: "'active'" },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
          { name: "updated_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: "statuses",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "name", type: "varchar" },
          { name: "code", type: "varchar", isUnique: true },
          { name: "description", type: "varchar", isNullable: true },
          { name: "is_initial", type: bool, default: booleanDefault(queryRunner, false) },
          { name: "is_resolved", type: bool, default: booleanDefault(queryRunner, false) },
          { name: "is_closed", type: bool, default: booleanDefault(queryRunner, false) },
          { name: "status", type: "varchar", default: "'active'" },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
          { name: "updated_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("statuses");
    await queryRunner.dropTable("severities");
    await queryRunner.dropTable("priorities");
    await queryRunner.dropTable("categories");
    await queryRunner.dropTable("ticket_types");
  }
}
