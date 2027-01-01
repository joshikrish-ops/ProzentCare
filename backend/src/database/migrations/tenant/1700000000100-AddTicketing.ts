import { MigrationInterface, QueryRunner, Table, TableColumn, TableForeignKey } from "typeorm";
import { datetimeType, finePrecision, currentTimestampDefault } from "../../migration-utils";

/**
 * Sprint 5's tenant-store schema additions: `token_version` on the existing
 * `users` table (TenantUser — customer-portal login now exists, see
 * modules/auth/customerAuth.*, and needs the same "logout revokes every
 * session" column master-store `User` already has), plus `tickets`,
 * `ticket_attachments`, and `ticket_history` (PRD §16/§22/§23/§36).
 *
 * Runs against every customer's own schema/database exactly like
 * InitTenant1700000000000 — see that file's doc comment for how/when
 * (`TenantConnectionManager`, not the `migration:run` CLI). A customer
 * provisioned before this sprint only gets this migration applied the next
 * time its tenant DataSource initializes and runs pending migrations —
 * there's no separate "backfill every existing tenant" step in Phase 1.
 *
 * `application_id`/`module_id`/`ticket_type_id`/`category_id`/
 * `priority_id`/`severity_id`/`status_id` on `tickets` are plain
 * `varchar(36)` columns with NO foreign key — see Ticket.ts's doc comment
 * for why a cross-database FK to the master store isn't something any of
 * the three engines can express portably.
 */
export class AddTicketing1700000000100 implements MigrationInterface {
  name = "AddTicketing1700000000100";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const ts = datetimeType(queryRunner);
    // See migration-utils.ts's doc comment — only ticket_history and
    // ticket_attachments need this (rows written back-to-back within one
    // request), `tickets.created_at`/`updated_at` don't (one row per call).
    const finePrec = finePrecision(queryRunner);

    await queryRunner.addColumn(
      "users",
      new TableColumn({ name: "token_version", type: "int", default: 0 }),
    );

    await queryRunner.createTable(
      new Table({
        name: "tickets",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "ticket_number", type: "varchar", isUnique: true },
          { name: "application_id", type: "varchar", length: "36" },
          { name: "module_id", type: "varchar", length: "36", isNullable: true },
          { name: "ticket_type_id", type: "varchar", length: "36" },
          { name: "category_id", type: "varchar", length: "36", isNullable: true },
          { name: "priority_id", type: "varchar", length: "36" },
          { name: "severity_id", type: "varchar", length: "36" },
          { name: "status_id", type: "varchar", length: "36" },
          { name: "summary", type: "varchar" },
          { name: "description", type: "text" },
          { name: "expected_result", type: "text", isNullable: true },
          { name: "actual_result", type: "text", isNullable: true },
          { name: "steps_to_reproduce", type: "text", isNullable: true },
          { name: "application_version", type: "varchar", isNullable: true },
          { name: "environment", type: "varchar", isNullable: true },
          { name: "browser", type: "varchar", isNullable: true },
          { name: "operating_system", type: "varchar", isNullable: true },
          { name: "device", type: "varchar", isNullable: true },
          { name: "business_impact", type: "varchar", isNullable: true },
          { name: "users_affected", type: "int", isNullable: true },
          { name: "customer_reference", type: "varchar", isNullable: true },
          { name: "tags", type: "varchar", isNullable: true },
          { name: "created_by", type: "varchar", length: "36" },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
          { name: "updated_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: "ticket_attachments",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "ticket_id", type: "varchar", length: "36" },
          { name: "file_name", type: "varchar" },
          { name: "storage_key", type: "varchar" },
          { name: "mime_type", type: "varchar" },
          { name: "size_bytes", type: "int" },
          { name: "uploaded_by", type: "varchar", length: "36" },
          { name: "created_at", type: ts, precision: finePrec, default: currentTimestampDefault(finePrec) },
        ],
      }),
    );
    await queryRunner.createForeignKey(
      "ticket_attachments",
      new TableForeignKey({
        columnNames: ["ticket_id"],
        referencedTableName: "tickets",
        referencedColumnNames: ["id"],
        onDelete: "CASCADE",
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: "ticket_history",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "ticket_id", type: "varchar", length: "36" },
          { name: "event_type", type: "varchar" },
          { name: "description", type: "varchar" },
          { name: "actor_id", type: "varchar", length: "36", isNullable: true },
          { name: "old_value", type: "varchar", isNullable: true },
          { name: "new_value", type: "varchar", isNullable: true },
          { name: "created_at", type: ts, precision: finePrec, default: currentTimestampDefault(finePrec) },
        ],
      }),
    );
    await queryRunner.createForeignKey(
      "ticket_history",
      new TableForeignKey({
        columnNames: ["ticket_id"],
        referencedTableName: "tickets",
        referencedColumnNames: ["id"],
        onDelete: "CASCADE",
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("ticket_history");
    await queryRunner.dropTable("ticket_attachments");
    await queryRunner.dropTable("tickets");
    await queryRunner.dropColumn("users", "token_version");
  }
}
