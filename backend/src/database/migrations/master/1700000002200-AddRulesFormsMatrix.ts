import { MigrationInterface, QueryRunner } from "typeorm";
import { columnHelpers, createTableWithIndexes } from "../../tableHelpers";

/** Phase 3C — business rules, custom fields, ticket forms and the priority matrix. */
export class AddRulesFormsMatrix1700000002200 implements MigrationInterface {
  name = "AddRulesFormsMatrix1700000002200";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const c = columnHelpers(queryRunner);
    await createTableWithIndexes(
      queryRunner,
      "business_rules",
      [
        c.pk(), c.str("name", "200"), c.str("description", "500", true), c.str("trigger_event", "40"), c.ref("customer_id", true), c.ref("application_id", true),
        c.text("conditions_json"), c.text("actions_json"), c.int("priority_order", 100), c.bool("stop_processing"), c.date("effective_from"), c.date("effective_to"),
        c.bool("is_active"), c.int("version_number", 1), c.stamp("created_at"), c.stamp("updated_at"),
      ],
      [{ columns: ["trigger_event", "is_active"] }],
    );
    await createTableWithIndexes(
      queryRunner,
      "business_rule_versions",
      [c.pk(), c.ref("rule_id"), c.int("version_number"), c.text("snapshot_json"), c.ref("created_by"), c.stamp("created_at")],
      [{ columns: ["rule_id", "version_number"], unique: true }],
    );
    await createTableWithIndexes(
      queryRunner,
      "custom_fields",
      [
        c.pk(), c.str("code", "60"), c.str("label", "200"), c.str("field_type", "20"), c.text("options_json"), c.str("help_text", "500", true),
        c.bool("customer_visible", true), c.bool("customer_editable", true), c.bool("is_active", true), c.int("max_length", undefined, true), c.stamp("created_at"), c.stamp("updated_at"),
      ],
      [{ columns: ["code"], unique: true }],
    );
    await createTableWithIndexes(
      queryRunner,
      "ticket_forms",
      [
        c.pk(), c.str("name", "200"), c.str("code", "60"), c.str("description", "500", true), c.str("context", "20"), c.ref("customer_id", true), c.ref("application_id", true),
        c.ref("ticket_type_id", true), c.ref("category_id", true), c.str("status", "20"), c.ref("active_version_id", true), c.stamp("created_at"), c.stamp("updated_at"),
      ],
      [{ columns: ["code"], unique: true }],
    );
    await createTableWithIndexes(
      queryRunner,
      "ticket_form_versions",
      [c.pk(), c.ref("form_id"), c.int("version_number"), c.text("definition_json"), c.date("published_at"), c.stamp("created_at")],
      [{ columns: ["form_id", "version_number"], unique: true }],
    );
    await createTableWithIndexes(queryRunner, "priority_matrices", [c.pk(), c.ref("customer_id", true), c.bool("enabled"), c.text("mapping_json"), c.stamp("updated_at")]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const t of ["priority_matrices", "ticket_form_versions", "ticket_forms", "custom_fields", "business_rule_versions", "business_rules"]) await queryRunner.dropTable(t);
  }
}
