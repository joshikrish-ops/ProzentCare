import { MigrationInterface, QueryRunner } from "typeorm";
import { columnHelpers, createTableWithIndexes } from "../../tableHelpers";

/** Phase 3B — approval definitions, delegations, cross-customer approval index and routing rules. */
export class AddApprovalsAndRouting1700000002100 implements MigrationInterface {
  name = "AddApprovalsAndRouting1700000002100";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const c = columnHelpers(queryRunner);
    await createTableWithIndexes(queryRunner, "approval_definitions", [
      c.pk(), c.str("name", "200"), c.str("description", "500", true), c.str("calendar_basis", "20"), c.ref("business_calendar_id", true),
      c.int("due_minutes", undefined, true), c.int("reminder_minutes", undefined, true), c.str("expiry_action", "20"), c.ref("escalation_user_id", true),
      c.bool("comment_required"), c.bool("allow_self_approval"), c.bool("allow_delegation", true),
      c.ref("rejection_status_id", true), c.ref("changes_status_id", true), c.bool("is_active", true), c.date("effective_from"), c.date("effective_to"),
      c.stamp("created_at"), c.stamp("updated_at"),
    ]);
    await createTableWithIndexes(
      queryRunner,
      "approval_steps",
      [c.pk(), c.ref("definition_id"), c.int("step_order"), c.str("name", "200"), c.str("approver_type", "20"), c.ref("approver_id", true), c.int("min_approvals", 1)],
      [{ columns: ["definition_id"] }],
    );
    await createTableWithIndexes(
      queryRunner,
      "approval_delegations",
      [c.pk(), c.ref("from_user_id"), c.ref("to_user_id"), c.date("starts_at"), c.date("ends_at"), c.str("reason", "500"), c.ref("created_by"), c.stamp("created_at")],
      [{ columns: ["to_user_id"] }],
    );
    await createTableWithIndexes(
      queryRunner,
      "approval_index",
      [
        c.pk(), c.ref("customer_id"), c.ref("approval_id"), c.str("subject_type", "30"), c.ref("subject_id"), c.str("subject_label", "255"),
        c.ref("approver_user_id"), c.str("approval_name", "200"), c.str("status", "30"), c.date("due_at"), c.stamp("created_at"),
      ],
      [{ columns: ["approver_user_id", "status"] }, { columns: ["approval_id"] }],
    );
    await createTableWithIndexes(queryRunner, "routing_rules", [
      c.pk(), c.str("name", "200"), c.int("priority_order", 100), c.bool("is_active", true), c.date("effective_from"), c.date("effective_to"),
      c.bool("stop_processing", true), c.str("trigger_events", "100"), c.text("conditions_json"), c.ref("business_calendar_id", true), c.ref("support_group_id", true),
      c.ref("assignee_id", true), c.str("strategy", "20"), c.str("routing_reason", "255", true), c.bool("notify", true), c.stamp("created_at"), c.stamp("updated_at"),
    ]);
    await createTableWithIndexes(queryRunner, "routing_settings", [c.pk(), c.ref("fallback_group_id", true), c.ref("manager_user_id", true), c.stamp("updated_at")]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const t of ["routing_settings", "routing_rules", "approval_index", "approval_delegations", "approval_steps", "approval_definitions"]) await queryRunner.dropTable(t);
  }
}
