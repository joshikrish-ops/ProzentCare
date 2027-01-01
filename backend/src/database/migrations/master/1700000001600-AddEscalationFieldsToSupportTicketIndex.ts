import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";
import { datetimeType } from "../../migration-utils";

/**
 * Sprint 26 (Dashboards) — the Support/Executive dashboards need an
 * "escalated tickets" KPI and trend across *every* customer, but
 * `TicketEscalation` (the actual per-event history — Sprint 25) lives in
 * each customer's own isolated tenant store, exactly the "fan out across
 * every tenant" problem `support_ticket_index`/`sla_instance_index` already
 * exist to avoid (development plan §1.1/§1.2). Rather than adding a third
 * master-store index table just to log every individual escalation event
 * cross-tenant, this denormalizes the same two fields `Ticket.escalationLevel`
 * already tracks (Sprint 19) onto the ticket's own cross-customer projection
 * row — `escalation_level` mirrors the tenant-store counter, and
 * `last_escalated_at` is the one timestamp a dashboard trend needs, with the
 * documented trade-off that a ticket escalated more than once in the window
 * contributes only its most recent escalation to any date-bucketed trend
 * (dashboards.service.ts's own doc comment covers this — the same kind of
 * "approximation over exact, in exchange for staying denormalized" call
 * already made for the SLA at-risk lead time and the SLA Worker's warning
 * offset).
 *
 * Both columns are nullable/zero-defaulted so a never-escalated ticket (the
 * overwhelming majority) is unambiguous: `escalation_level = 0`,
 * `last_escalated_at = NULL`.
 */
export class AddEscalationFieldsToSupportTicketIndex1700000001600 implements MigrationInterface {
  name = "AddEscalationFieldsToSupportTicketIndex1700000001600";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const datetime = datetimeType(queryRunner);

    await queryRunner.addColumns("support_ticket_index", [
      new TableColumn({ name: "escalation_level", type: "int", default: 0 }),
      new TableColumn({ name: "last_escalated_at", type: datetime, isNullable: true }),
    ]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumns("support_ticket_index", ["escalation_level", "last_escalated_at"]);
  }
}
