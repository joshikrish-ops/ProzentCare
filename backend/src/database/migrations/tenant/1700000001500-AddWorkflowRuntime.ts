import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";
import { columnHelpers, createTableWithIndexes } from "../../tableHelpers";

/** Phase 3A — ticket version, workflow instances and history, outbox and persisted due work. */
export class AddWorkflowRuntime1700000001500 implements MigrationInterface {
  name = "AddWorkflowRuntime1700000001500";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const c = columnHelpers(queryRunner);
    await queryRunner.addColumn("tickets", new TableColumn({ name: "version", type: "int", default: 1 }));

    await createTableWithIndexes(
      queryRunner,
      "workflow_instances",
      [
        c.pk(), c.ref("ticket_id"), c.ref("workflow_id"), c.ref("workflow_version_id"), c.ref("current_state_id", true),
        c.str("instance_status", "20"), c.text("snapshot_json"),
        c.date("started_at"), c.date("completed_at"), c.date("last_transition_at"), c.stamp("created_at"), c.stamp("updated_at"),
      ],
      [{ columns: ["ticket_id"], unique: true }],
    );
    await createTableWithIndexes(
      queryRunner,
      "workflow_transition_history",
      [
        c.pk(), c.ref("workflow_instance_id"), c.ref("ticket_id"), c.ref("transition_id", true),
        c.ref("from_status_id", true), c.ref("to_status_id", true), c.ref("actor_id", true), c.str("actor_name", "255", true),
        c.str("trigger_source", "30"), c.str("reason", "500", true), c.str("result", "20"), c.str("detail", "500", true), c.stamp("created_at"),
      ],
      [{ columns: ["ticket_id"] }, { columns: ["result"] }],
    );
    await createTableWithIndexes(
      queryRunner,
      "outbox_events",
      [
        c.pk(), c.str("event_type", "50"), c.ref("aggregate_id"), c.int("schema_version", 1), c.text("payload"),
        c.str("correlation_id", "36", true), c.str("status", "20"), c.int("attempts", 0), c.str("last_error", "500", true),
        c.date("next_attempt_at"), c.stamp("occurred_at"), c.date("delivered_at"),
      ],
      [{ columns: ["status", "next_attempt_at"] }],
    );
    await createTableWithIndexes(
      queryRunner,
      "due_work",
      [
        c.pk(), c.str("kind", "30"), c.ref("subject_id"), c.date("due_at"), c.str("status", "20"), c.text("payload"),
        c.int("attempts", 0), c.str("last_error", "500", true), c.stamp("created_at"), c.stamp("updated_at"),
      ],
      [{ columns: ["status", "due_at"] }, { columns: ["subject_id", "kind"] }],
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of ["due_work", "outbox_events", "workflow_transition_history", "workflow_instances"]) await queryRunner.dropTable(table);
    await queryRunner.dropColumn("tickets", "version");
  }
}
