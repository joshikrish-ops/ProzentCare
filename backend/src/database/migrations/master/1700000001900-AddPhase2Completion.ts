import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";
import { booleanDefault, booleanType, datetimeType } from "../../migration-utils";

/** Phase 2 completion: per-dimension pause rules, breaks and partial holidays, policy effective dates, warning levels, escalation scope and report columns. */
export class AddPhase2Completion1700000001900 implements MigrationInterface {
  private columns(queryRunner: QueryRunner): Record<string, TableColumn[]> {
    const ts = datetimeType(queryRunner);
    const text = (name: string, length = "36") => new TableColumn({ name, type: "varchar", length, isNullable: true });
    const int = (name: string) => new TableColumn({ name, type: "int", isNullable: true });
    const date = (name: string) => new TableColumn({ name, type: ts, isNullable: true });

    return {
      statuses: [
        new TableColumn({ name: "pauses_response_sla", type: booleanType(queryRunner), default: booleanDefault(queryRunner, false) }),
      ],
      business_calendar_hours: [text("break_start_time", "5"), text("break_end_time", "5")],
      business_calendar_holidays: [text("start_time", "5"), text("end_time", "5")],
      sla_policies: [date("effective_from"), date("effective_to")],
      sla_policy_rules: [int("critical_threshold_percent"), int("warning_remaining_minutes")],
      escalation_rules: [text("customer_id"), text("application_id"), text("priority_id"), text("severity_id")],
      sla_instance_index: [
        date("responded_at"),
        date("resolved_at"),
        int("response_target_minutes"),
        int("resolution_target_minutes"),
        int("paused_minutes"),
      ],
      support_ticket_index: [text("support_level_id"), text("sla_policy_id")],
    };
  }

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [table, columns] of Object.entries(this.columns(queryRunner))) {
      for (const column of columns) await queryRunner.addColumn(table, column);
    }
    // Statuses that already paused the SLA paused both clocks; they keep doing so.
    const q = (name: string) => queryRunner.connection.driver.escape(name);
    await queryRunner.query(`UPDATE ${q("statuses")} SET ${q("pauses_response_sla")} = ${q("pauses_sla")}`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [table, columns] of Object.entries(this.columns(queryRunner))) {
      for (const column of columns) await queryRunner.dropColumn(table, column.name);
    }
  }
}
