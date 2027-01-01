import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";
import { columnHelpers, createTableWithIndexes } from "../../tableHelpers";

/** Phase 3C — rule execution log, custom field values, and impact/urgency on tickets. */
export class AddRuleExecutionsAndFields1700000001700 implements MigrationInterface {
  name = "AddRuleExecutionsAndFields1700000001700";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const c = columnHelpers(queryRunner);
    await createTableWithIndexes(
      queryRunner,
      "rule_executions",
      [
        c.pk(), c.ref("event_id"), c.ref("rule_id"), c.str("rule_name", "200"), c.int("rule_version"), c.ref("ticket_id"), c.str("trigger_event", "40"),
        c.str("result", "20"), c.text("actions_json"), c.str("failure_reason", "500", true), c.int("attempts", 1), c.stamp("created_at"),
      ],
      [{ columns: ["event_id", "rule_id"], unique: true }, { columns: ["ticket_id"] }, { columns: ["result"] }],
    );
    await createTableWithIndexes(
      queryRunner,
      "ticket_field_values",
      [c.pk(), c.ref("ticket_id"), c.str("field_code", "60"), c.text("value_json"), c.ref("form_version_id", true), c.stamp("updated_at")],
      [{ columns: ["ticket_id", "field_code"], unique: true }],
    );
    await queryRunner.addColumns("tickets", [
      new TableColumn(c.str("impact", "10", true)),
      new TableColumn(c.str("urgency", "10", true)),
      new TableColumn(c.str("priority_override_reason", "500", true)),
    ]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const column of ["impact", "urgency", "priority_override_reason"]) await queryRunner.dropColumn("tickets", column);
    for (const t of ["ticket_field_values", "rule_executions"]) await queryRunner.dropTable(t);
  }
}
