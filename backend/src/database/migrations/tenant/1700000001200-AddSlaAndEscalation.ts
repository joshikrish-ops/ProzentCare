import { MigrationInterface, QueryRunner, Table, TableColumn, TableForeignKey } from "typeorm";
import { booleanDefault, booleanType, crossCascadeOnDelete, datetimeType, finePrecision, currentTimestampDefault } from "../../migration-utils";

/**
 * Phase 2 PRD — SLA Management & Escalation, Sprint 19 ("SLA Foundation").
 * Tenant-store counterpart to the master migration of the same name: the
 * six new `tickets` columns (Ticket.ts's "Phase 2" block) plus
 * `sla_instances`, `sla_pauses`, `sla_events`, `ticket_escalations`.
 *
 * `sla_events.threshold` is `NOT NULL DEFAULT 0` (never a bare nullable
 * column) specifically so its composite unique index is portable across
 * all three engines — see `SlaEvent.ts`'s doc comment and
 * `migration-utils.ts` for the MSSQL NULL-in-unique-index pitfall this
 * sidesteps.
 *
 * `ticket_escalations.sla_instance_id -> sla_instances.id` uses
 * `crossCascadeOnDelete()` (found live against the project's own remote
 * MSSQL server, Sprint 28's tenant-migration catch-up run, the same class
 * of bug as `AddCommentAttachmentLink1700000001100`'s `comment_id` FK):
 * `tickets` already reaches `ticket_escalations` two ways — directly
 * (`ticket_escalations.ticket_id`, `ON DELETE CASCADE`) and via
 * `sla_instances` (`sla_instances.ticket_id`, `ON DELETE CASCADE`, then
 * this FK, `ON DELETE SET NULL`) — which SQL Server rejects outright as a
 * second cascade path to the same descendant table, though Postgres and
 * MySQL apply it without complaint. No application code deletes an
 * `SlaInstance` row directly today (same "schema hygiene, not an active
 * path" status as `TicketAttachment.ts`'s own `ticket_id` FK comment), so
 * MSSQL's `NO ACTION` resolution needs no compensating application-level
 * null-out the way `AddCommentAttachmentLink`'s did — but a future feature
 * that does delete `SlaInstance` rows independently of their ticket (e.g.
 * a retention/archival job) will need one, on MSSQL specifically, exactly
 * like `tickets.service.ts`'s `deleteComment()` already does for the
 * comment-attachment case.
 *
 * Runs against every customer's own schema/database, same as every other
 * tenant migration (`AddTicketProcessing1700000000200`'s doc comment).
 */
export class AddSlaAndEscalation1700000001200 implements MigrationInterface {
  name = "AddSlaAndEscalation1700000001200";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const ts = datetimeType(queryRunner);
    const bool = booleanType(queryRunner);
    const finePrec = finePrecision(queryRunner);

    // --- tickets: six new SLA/escalation columns --------------------------
    await queryRunner.addColumn(
      "tickets",
      new TableColumn({ name: "support_level_id", type: "varchar", length: "36", isNullable: true }),
    );
    await queryRunner.addColumn(
      "tickets",
      new TableColumn({ name: "support_group_id", type: "varchar", length: "36", isNullable: true }),
    );
    await queryRunner.addColumn(
      "tickets",
      new TableColumn({ name: "sla_policy_id", type: "varchar", length: "36", isNullable: true }),
    );
    await queryRunner.addColumn(
      "tickets",
      new TableColumn({ name: "sla_response_state", type: "varchar", isNullable: true }),
    );
    await queryRunner.addColumn(
      "tickets",
      new TableColumn({ name: "sla_resolution_state", type: "varchar", isNullable: true }),
    );
    await queryRunner.addColumn(
      "tickets",
      new TableColumn({ name: "escalation_level", type: "int", default: 0 }),
    );

    // --- sla_instances -----------------------------------------------------
    await queryRunner.createTable(
      new Table({
        name: "sla_instances",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "ticket_id", type: "varchar", length: "36" },
          { name: "cycle_number", type: "int", default: 1 },
          { name: "sla_policy_id", type: "varchar", length: "36" },
          { name: "sla_policy_version_id", type: "varchar", length: "36" },
          { name: "priority_id_at_creation", type: "varchar", length: "36" },
          { name: "response_time_minutes", type: "int" },
          { name: "resolution_time_minutes", type: "int" },
          { name: "response_state", type: "varchar", default: "'NOT_STARTED'" },
          { name: "resolution_state", type: "varchar", default: "'NOT_STARTED'" },
          { name: "response_due_at", type: ts, isNullable: true },
          { name: "resolution_due_at", type: ts, isNullable: true },
          { name: "responded_at", type: ts, isNullable: true },
          { name: "resolved_at", type: ts, isNullable: true },
          { name: "total_paused_minutes", type: "int", default: 0 },
          { name: "is_active", type: bool, default: booleanDefault(queryRunner, true) },
          { name: "created_at", type: ts, precision: finePrec, default: currentTimestampDefault(finePrec) },
          { name: "updated_at", type: ts, precision: finePrec, default: currentTimestampDefault(finePrec) },
        ],
        uniques: [{ name: "UQ_sla_instance_cycle", columnNames: ["ticket_id", "cycle_number"] }],
      }),
    );
    await queryRunner.createForeignKey(
      "sla_instances",
      new TableForeignKey({
        columnNames: ["ticket_id"],
        referencedTableName: "tickets",
        referencedColumnNames: ["id"],
        onDelete: "CASCADE",
      }),
    );

    // --- sla_pauses ----------------------------------------------------
    await queryRunner.createTable(
      new Table({
        name: "sla_pauses",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "sla_instance_id", type: "varchar", length: "36" },
          { name: "paused_at", type: ts },
          { name: "resumed_at", type: ts, isNullable: true },
          { name: "reason", type: "varchar", isNullable: true },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
      }),
    );
    await queryRunner.createForeignKey(
      "sla_pauses",
      new TableForeignKey({
        columnNames: ["sla_instance_id"],
        referencedTableName: "sla_instances",
        referencedColumnNames: ["id"],
        onDelete: "CASCADE",
      }),
    );

    // --- sla_events --------------------------------------------------
    // `threshold` is NOT NULL DEFAULT 0 — see this file's doc comment and
    // SlaEvent.ts for why a nullable column here would break on MSSQL.
    await queryRunner.createTable(
      new Table({
        name: "sla_events",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "sla_instance_id", type: "varchar", length: "36" },
          { name: "event_type", type: "varchar" },
          { name: "threshold", type: "int", default: 0 },
          { name: "occurred_at", type: ts },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
        uniques: [{ name: "UQ_sla_event_idempotency", columnNames: ["sla_instance_id", "event_type", "threshold"] }],
      }),
    );
    await queryRunner.createForeignKey(
      "sla_events",
      new TableForeignKey({
        columnNames: ["sla_instance_id"],
        referencedTableName: "sla_instances",
        referencedColumnNames: ["id"],
        onDelete: "CASCADE",
      }),
    );

    // --- ticket_escalations ------------------------------------------------
    await queryRunner.createTable(
      new Table({
        name: "ticket_escalations",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "ticket_id", type: "varchar", length: "36" },
          { name: "sla_instance_id", type: "varchar", length: "36", isNullable: true },
          { name: "escalation_rule_id", type: "varchar", length: "36", isNullable: true },
          { name: "trigger_type", type: "varchar" },
          { name: "from_support_level_id", type: "varchar", length: "36", isNullable: true },
          { name: "to_support_group_id", type: "varchar", length: "36" },
          { name: "status", type: "varchar", default: "'PENDING'" },
          { name: "triggered_at", type: ts },
          { name: "acknowledged_at", type: ts, isNullable: true },
          { name: "acknowledged_by", type: "varchar", length: "36", isNullable: true },
          { name: "notes", type: "text", isNullable: true },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
          { name: "updated_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
      }),
    );
    await queryRunner.createForeignKeys("ticket_escalations", [
      new TableForeignKey({
        columnNames: ["ticket_id"],
        referencedTableName: "tickets",
        referencedColumnNames: ["id"],
        onDelete: "CASCADE",
      }),
      new TableForeignKey({
        columnNames: ["sla_instance_id"],
        referencedTableName: "sla_instances",
        referencedColumnNames: ["id"],
        onDelete: crossCascadeOnDelete(queryRunner, "SET NULL"),
      }),
    ]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("ticket_escalations");
    await queryRunner.dropTable("sla_events");
    await queryRunner.dropTable("sla_pauses");
    await queryRunner.dropTable("sla_instances");
    await queryRunner.dropColumn("tickets", "escalation_level");
    await queryRunner.dropColumn("tickets", "sla_resolution_state");
    await queryRunner.dropColumn("tickets", "sla_response_state");
    await queryRunner.dropColumn("tickets", "sla_policy_id");
    await queryRunner.dropColumn("tickets", "support_group_id");
    await queryRunner.dropColumn("tickets", "support_level_id");
  }
}
