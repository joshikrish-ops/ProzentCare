import { MigrationInterface, QueryRunner } from "typeorm";
import { columnHelpers, createTableWithIndexes } from "../../tableHelpers";

/** Phase 3B — approval runtime (subject type and ID, so later record types can reuse it) and ticket links. */
export class AddApprovalsAndLinks1700000001600 implements MigrationInterface {
  name = "AddApprovalsAndLinks1700000001600";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const c = columnHelpers(queryRunner);
    await createTableWithIndexes(
      queryRunner,
      "approval_instances",
      [
        c.pk(), c.str("subject_type", "30"), c.ref("subject_id"), c.ref("workflow_instance_id", true), c.ref("definition_id"),
        c.ref("transition_id", true), c.ref("from_status_id", true), c.ref("to_status_id", true), c.str("name", "200"), c.str("status", "30"),
        c.int("current_step", 1), c.ref("requested_by"), c.str("requested_by_name", "255"), c.text("snapshot_json"), c.date("due_at"),
        c.date("completed_at"), c.date("consumed_at"), c.stamp("created_at"),
      ],
      [{ columns: ["subject_type", "subject_id"] }, { columns: ["status"] }],
    );
    await createTableWithIndexes(
      queryRunner,
      "approval_assignments",
      [c.pk(), c.ref("approval_id"), c.int("step_order"), c.str("step_name", "200"), c.ref("approver_id"), c.str("approver_kind", "20"), c.str("approver_name", "255"), c.int("min_approvals", 1), c.str("status", "20")],
      [{ columns: ["approval_id"] }],
    );
    await createTableWithIndexes(
      queryRunner,
      "approval_decisions",
      [c.pk(), c.ref("approval_id"), c.ref("assignment_id"), c.ref("decided_by"), c.str("decided_by_name", "255"), c.ref("on_behalf_of", true), c.str("decision", "30"), c.str("comment", "1000", true), c.stamp("decided_at")],
      [{ columns: ["assignment_id"], unique: true }, { columns: ["approval_id"] }],
    );
    await createTableWithIndexes(
      queryRunner,
      "ticket_links",
      [c.pk(), c.ref("source_ticket_id"), c.ref("target_ticket_id"), c.str("link_type", "20"), c.ref("created_by"), c.stamp("created_at")],
      [{ columns: ["source_ticket_id", "target_ticket_id"], unique: true }, { columns: ["target_ticket_id"] }],
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const t of ["ticket_links", "approval_decisions", "approval_assignments", "approval_instances"]) await queryRunner.dropTable(t);
  }
}
