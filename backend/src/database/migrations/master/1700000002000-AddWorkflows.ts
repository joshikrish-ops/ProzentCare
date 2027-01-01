import { MigrationInterface, QueryRunner } from "typeorm";
import { columnHelpers, createTableWithIndexes } from "../../tableHelpers";

/** Phase 3A — workflow definitions (PRD §22.1–§22.4) and auto-close settings (§9.6). */
export class AddWorkflows1700000002000 implements MigrationInterface {
  name = "AddWorkflows1700000002000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const c = columnHelpers(queryRunner);

    await createTableWithIndexes(
      queryRunner,
      "workflows",
      [
        c.pk(), c.str("workflow_code", "50"), c.str("workflow_name"), c.str("description", "500", true),
        c.bool("is_global_default"),
        c.ref("customer_id", true), c.ref("application_id", true), c.ref("application_module_id", true),
        c.ref("ticket_type_id", true), c.ref("category_id", true), c.ref("priority_id", true), c.ref("severity_id", true),
        c.str("status", "20"), c.ref("active_version_id", true),
        c.ref("created_by", true), c.stamp("created_at"), c.ref("updated_by", true), c.stamp("updated_at"),
      ],
      [{ columns: ["workflow_code"], unique: true }],
    );
    await createTableWithIndexes(
      queryRunner,
      "workflow_versions",
      [
        c.pk(), c.ref("workflow_id"), c.int("version_number"), c.str("status", "20"), c.bool("allow_override", true),
        c.date("published_at"), c.ref("published_by", true), c.stamp("created_at"),
      ],
      [{ columns: ["workflow_id", "version_number"], unique: true }],
    );
    await createTableWithIndexes(
      queryRunner,
      "workflow_states",
      [
        c.pk(), c.ref("workflow_version_id"), c.ref("status_id"), c.str("state_key", "50"), c.str("description", "500", true),
        c.str("state_type", "20"), c.bool("is_initial"), c.bool("is_terminal"), c.bool("is_customer_visible", true),
        c.nullableBool("response_sla_pause_override"), c.nullableBool("resolution_sla_pause_override"), c.int("display_order", 0),
      ],
      [{ columns: ["workflow_version_id", "status_id"], unique: true }],
    );
    await createTableWithIndexes(
      queryRunner,
      "workflow_transitions",
      [
        c.pk(), c.ref("workflow_version_id"), c.str("transition_code", "80"), c.str("transition_name"),
        c.ref("from_state_id"), c.ref("to_state_id"),
        c.bool("is_automatic"), c.bool("customer_available"), c.bool("comment_required"),
        c.text("guard_definition_json"), c.text("required_fields_json"), c.text("required_roles_json"), c.text("required_groups_json"),
        c.ref("approval_definition_id", true), c.bool("is_active", true),
      ],
      [{ columns: ["workflow_version_id"] }],
    );
    await createTableWithIndexes(queryRunner, "auto_close_settings", [
      c.pk(), c.ref("customer_id", true), c.bool("enabled"), c.int("days", 7), c.date("enabled_at"), c.ref("updated_by", true), c.stamp("updated_at"),
    ]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of ["auto_close_settings", "workflow_transitions", "workflow_states", "workflow_versions", "workflows"]) await queryRunner.dropTable(table);
  }
}
