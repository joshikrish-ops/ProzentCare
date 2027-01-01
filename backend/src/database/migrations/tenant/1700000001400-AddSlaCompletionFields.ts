import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";
import { datetimeType } from "../../migration-utils";

/** Phase 2 completion: breach timestamps, the calendar snapshot used to extend due dates after a pause, and escalation detail. */
export class AddSlaCompletionFields1700000001400 implements MigrationInterface {
  private columns(queryRunner: QueryRunner): Record<string, TableColumn[]> {
    const ts = datetimeType(queryRunner);
    const text = (name: string, length = "36") => new TableColumn({ name, type: "varchar", length, isNullable: true });
    const date = (name: string) => new TableColumn({ name, type: ts, isNullable: true });

    return {
      sla_instances: [date("response_breached_at"), date("resolution_breached_at"), text("calculation_mode", "20"), text("business_calendar_id")],
      sla_pauses: [text("dimension", "10")],
      ticket_escalations: [text("from_support_group_id"), text("previous_assignee_id"), text("escalated_by_name", "200")],
    };
  }

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [table, columns] of Object.entries(this.columns(queryRunner))) {
      for (const column of columns) await queryRunner.addColumn(table, column);
    }

    // MySQL/MariaDB timestamps keep whole seconds by default, which leaves two escalations
    // in the same second in no particular order. Raw SQL keeps the existing values.
    if (queryRunner.connection.options.type === "mysql") {
      await queryRunner.query("ALTER TABLE `ticket_escalations` MODIFY `triggered_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)");
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [table, columns] of Object.entries(this.columns(queryRunner))) {
      for (const column of columns) await queryRunner.dropColumn(table, column.name);
    }
  }
}
