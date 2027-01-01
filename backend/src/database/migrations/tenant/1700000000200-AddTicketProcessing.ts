import { MigrationInterface, QueryRunner, Table, TableColumn, TableForeignKey } from "typeorm";
import { booleanDefault, booleanType, datetimeType, finePrecision, currentTimestampDefault } from "../../migration-utils";

/**
 * Sprint 6's tenant-store schema additions (PRD §18-§22/§33/§34/§36,
 * development plan's Sprint 6 note): `assigned_to`/`resolved_at`/
 * `closed_at` on the existing `tickets` table, plus new `ticket_comments`
 * (public comments AND internal notes — see TicketComment.ts's doc comment
 * for why one table, not two) and `audit_logs` tables.
 *
 * Runs against every customer's own schema/database exactly like
 * AddTicketing1700000000100 — see that file's doc comment for how/when.
 *
 * `assigned_to` is a plain `varchar(36)` with NO foreign key, same reason
 * as every other cross-store reference column on `tickets` (see Ticket.ts)
 * — it points at the master store's `users` table, a different database
 * connection entirely.
 */
export class AddTicketProcessing1700000000200 implements MigrationInterface {
  name = "AddTicketProcessing1700000000200";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const ts = datetimeType(queryRunner);
    const boolType = booleanType(queryRunner);
    const falseDefault = booleanDefault(queryRunner, false);
    // See migration-utils.ts's doc comment — ticket_comments and audit_logs
    // both need this for the same reason ticket_history/ticket_attachments
    // do: several rows can be written back-to-back within one request (a
    // status change writes one ticket_history row and one audit_logs row
    // together) and still need to sort deterministically by created_at.
    const finePrec = finePrecision(queryRunner);

    await queryRunner.addColumn(
      "tickets",
      new TableColumn({ name: "assigned_to", type: "varchar", length: "36", isNullable: true }),
    );
    await queryRunner.addColumn(
      "tickets",
      new TableColumn({ name: "resolved_at", type: ts, isNullable: true }),
    );
    await queryRunner.addColumn(
      "tickets",
      new TableColumn({ name: "closed_at", type: ts, isNullable: true }),
    );

    await queryRunner.createTable(
      new Table({
        name: "ticket_comments",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "ticket_id", type: "varchar", length: "36" },
          { name: "author_id", type: "varchar", length: "36" },
          { name: "author_name", type: "varchar" },
          { name: "author_type", type: "varchar" },
          { name: "is_internal", type: boolType, default: falseDefault },
          { name: "comment", type: "text" },
          { name: "created_at", type: ts, precision: finePrec, default: currentTimestampDefault(finePrec) },
          { name: "updated_at", type: ts, precision: finePrec, default: currentTimestampDefault(finePrec) },
        ],
      }),
    );
    await queryRunner.createForeignKey(
      "ticket_comments",
      new TableForeignKey({
        columnNames: ["ticket_id"],
        referencedTableName: "tickets",
        referencedColumnNames: ["id"],
        onDelete: "CASCADE",
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: "audit_logs",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "actor_id", type: "varchar", length: "36" },
          { name: "actor_name", type: "varchar" },
          { name: "action", type: "varchar" },
          { name: "entity", type: "varchar" },
          { name: "entity_id", type: "varchar", length: "36" },
          { name: "old_value", type: "varchar", isNullable: true },
          { name: "new_value", type: "varchar", isNullable: true },
          { name: "ip_address", type: "varchar", isNullable: true },
          { name: "user_agent", type: "varchar", length: "500", isNullable: true },
          { name: "created_at", type: ts, precision: finePrec, default: currentTimestampDefault(finePrec) },
        ],
      }),
    );
    // No FK to `tickets` — audit_logs.entity_id is deliberately a free
    // reference to "whatever `entity` names" (see AuditLog.ts's doc
    // comment on why `entity` isn't an enum), not always a ticket, even
    // though Phase 1 only ever writes ticket rows here.
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("audit_logs");
    await queryRunner.dropTable("ticket_comments");
    await queryRunner.dropColumn("tickets", "closed_at");
    await queryRunner.dropColumn("tickets", "resolved_at");
    await queryRunner.dropColumn("tickets", "assigned_to");
  }
}
