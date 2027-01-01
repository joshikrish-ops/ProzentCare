import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";
import { datetimeType } from "../../migration-utils";

/**
 * Sprint 23 (SLA UI) — the vendor Ticket Queue (`support_ticket_index`, the
 * cross-customer master projection `SupportTicketIndex.ts` describes) has no
 * SLA fields at all today, so the queue can't show an SLA column or filter
 * an "At Risk" view without opening every tenant connection per row. This
 * denormalizes the same 4 fields `SlaInstanceIndex` already tracks
 * (response/resolution state + due-at) onto the ticket's own index row —
 * same "best-effort projection, never the source of truth" contract as
 * every other column on this table.
 *
 * Nullable throughout: a ticket with no SLA policy attached (or none yet
 * evaluated) simply has all four columns `NULL`, which the queue renders as
 * "No SLA" rather than a false "at risk"/"met" state.
 *
 * `sla_response_state`/`sla_resolution_state` use `varchar` explicitly (no
 * `booleanType()`-style helper needed here since varchar is already
 * portable across all three engines) — kept a plain string rather than an
 * FK/enum column so this table doesn't have to import `SlaState` from
 * `entities/master/SlaInstanceIndex.ts` at the DDL layer; the entity-level
 * `type: "varchar"` annotation is what actually matters for the
 * cross-file-string-literal-union gotcha (see that file's own columns).
 */
export class AddSlaFieldsToSupportTicketIndex1700000001500 implements MigrationInterface {
  name = "AddSlaFieldsToSupportTicketIndex1700000001500";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const datetime = datetimeType(queryRunner);

    await queryRunner.addColumns("support_ticket_index", [
      new TableColumn({ name: "sla_response_state", type: "varchar", isNullable: true }),
      new TableColumn({ name: "sla_resolution_state", type: "varchar", isNullable: true }),
      new TableColumn({ name: "sla_response_due_at", type: datetime, isNullable: true }),
      new TableColumn({ name: "sla_resolution_due_at", type: datetime, isNullable: true }),
    ]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumns("support_ticket_index", [
      "sla_response_state",
      "sla_resolution_state",
      "sla_response_due_at",
      "sla_resolution_due_at",
    ]);
  }
}
