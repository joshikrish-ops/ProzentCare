import { MigrationInterface, QueryRunner, Table, TableForeignKey } from "typeorm";
import { booleanDefault, booleanType, datetimeType, restrictOnDelete } from "../../migration-utils";

/**
 * Phase 2 PRD — SLA Management & Escalation, Sprint 19 ("SLA Foundation").
 * Adds every master-store table the development plan's §1.1 placement
 * table calls for: support levels/groups/membership, business calendars
 * (hours + holidays), the SLA policy/version/rule hierarchy, escalation
 * rules, and the `sla_instance_index` denormalized cross-tenant projection
 * (§1.2). No data lives in most of these yet except `support_levels` and
 * one default `business_calendars` row — see `seeds/seedSlaDefaults.ts`;
 * `sla_instance_index` stays empty until Sprint 21's initialization hook.
 *
 * Table creation order follows FK dependency: support_levels ->
 * support_groups -> support_group_members; business_calendars ->
 * business_calendar_hours/holidays; sla_policies -> sla_policy_versions ->
 * sla_policy_rules; escalation_rules (depends on sla_policies,
 * support_levels, support_groups, all already created); sla_instance_index
 * last (no FKs — master-store index tables never carry real FKs, same as
 * `support_ticket_index`).
 */
export class AddSlaAndEscalation1700000001300 implements MigrationInterface {
  name = "AddSlaAndEscalation1700000001300";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const ts = datetimeType(queryRunner);
    const bool = booleanType(queryRunner);
    const boolFalse = booleanDefault(queryRunner, false);
    const boolTrue = booleanDefault(queryRunner, true);
    const restrict = restrictOnDelete(queryRunner);

    // --- support_levels (L1/L2/L3) ------------------------------------
    await queryRunner.createTable(
      new Table({
        name: "support_levels",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "name", type: "varchar" },
          { name: "code", type: "varchar", isUnique: true },
          { name: "description", type: "varchar", isNullable: true },
          { name: "level", type: "int" },
          { name: "status", type: "varchar", default: "'active'" },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
          { name: "updated_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
      }),
    );

    // --- support_groups -------------------------------------------------
    await queryRunner.createTable(
      new Table({
        name: "support_groups",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "name", type: "varchar", isUnique: true },
          { name: "description", type: "varchar", isNullable: true },
          { name: "support_level_id", type: "varchar", length: "36" },
          { name: "status", type: "varchar", default: "'active'" },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
          { name: "updated_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
      }),
    );
    await queryRunner.createForeignKey(
      "support_groups",
      new TableForeignKey({
        columnNames: ["support_level_id"],
        referencedTableName: "support_levels",
        referencedColumnNames: ["id"],
        onDelete: restrict,
      }),
    );

    // --- support_group_members ------------------------------------------
    await queryRunner.createTable(
      new Table({
        name: "support_group_members",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "support_group_id", type: "varchar", length: "36" },
          { name: "user_id", type: "varchar", length: "36" },
          { name: "role", type: "varchar", default: "'member'" },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
        uniques: [{ name: "UQ_support_group_member", columnNames: ["support_group_id", "user_id"] }],
      }),
    );
    await queryRunner.createForeignKey(
      "support_group_members",
      new TableForeignKey({
        columnNames: ["support_group_id"],
        referencedTableName: "support_groups",
        referencedColumnNames: ["id"],
        onDelete: "CASCADE",
      }),
    );
    await queryRunner.createForeignKey(
      "support_group_members",
      new TableForeignKey({
        columnNames: ["user_id"],
        referencedTableName: "users",
        referencedColumnNames: ["id"],
        onDelete: restrict,
      }),
    );

    // --- business_calendars ----------------------------------------------
    await queryRunner.createTable(
      new Table({
        name: "business_calendars",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "name", type: "varchar", isUnique: true },
          { name: "description", type: "varchar", isNullable: true },
          { name: "timezone", type: "varchar" },
          { name: "is_default", type: bool, default: boolFalse },
          { name: "status", type: "varchar", default: "'active'" },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
          { name: "updated_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
      }),
    );

    // --- business_calendar_hours ------------------------------------------
    await queryRunner.createTable(
      new Table({
        name: "business_calendar_hours",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "business_calendar_id", type: "varchar", length: "36" },
          { name: "day_of_week", type: "int" },
          { name: "is_working_day", type: bool, default: boolTrue },
          { name: "start_time", type: "varchar", length: "5" },
          { name: "end_time", type: "varchar", length: "5" },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
        uniques: [{ name: "UQ_business_calendar_hours_day", columnNames: ["business_calendar_id", "day_of_week"] }],
      }),
    );
    await queryRunner.createForeignKey(
      "business_calendar_hours",
      new TableForeignKey({
        columnNames: ["business_calendar_id"],
        referencedTableName: "business_calendars",
        referencedColumnNames: ["id"],
        onDelete: "CASCADE",
      }),
    );

    // --- business_calendar_holidays ----------------------------------------
    await queryRunner.createTable(
      new Table({
        name: "business_calendar_holidays",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "business_calendar_id", type: "varchar", length: "36" },
          { name: "date", type: "varchar", length: "10" },
          { name: "name", type: "varchar" },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
        uniques: [{ name: "UQ_business_calendar_holiday_date", columnNames: ["business_calendar_id", "date"] }],
      }),
    );
    await queryRunner.createForeignKey(
      "business_calendar_holidays",
      new TableForeignKey({
        columnNames: ["business_calendar_id"],
        referencedTableName: "business_calendars",
        referencedColumnNames: ["id"],
        onDelete: "CASCADE",
      }),
    );

    // --- sla_policies --------------------------------------------------
    await queryRunner.createTable(
      new Table({
        name: "sla_policies",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "name", type: "varchar" },
          { name: "description", type: "varchar", isNullable: true },
          { name: "customer_id", type: "varchar", length: "36", isNullable: true },
          { name: "application_id", type: "varchar", length: "36", isNullable: true },
          { name: "ticket_type_id", type: "varchar", length: "36", isNullable: true },
          { name: "severity_id", type: "varchar", length: "36", isNullable: true },
          { name: "is_active", type: bool, default: boolFalse },
          { name: "created_by", type: "varchar", length: "36", isNullable: true },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
          { name: "updated_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
      }),
    );
    await queryRunner.createForeignKeys("sla_policies", [
      new TableForeignKey({
        columnNames: ["customer_id"],
        referencedTableName: "customers",
        referencedColumnNames: ["id"],
        onDelete: "SET NULL",
      }),
      new TableForeignKey({
        columnNames: ["application_id"],
        referencedTableName: "applications",
        referencedColumnNames: ["id"],
        onDelete: "SET NULL",
      }),
      new TableForeignKey({
        columnNames: ["ticket_type_id"],
        referencedTableName: "ticket_types",
        referencedColumnNames: ["id"],
        onDelete: "SET NULL",
      }),
      new TableForeignKey({
        columnNames: ["severity_id"],
        referencedTableName: "severities",
        referencedColumnNames: ["id"],
        onDelete: "SET NULL",
      }),
    ]);

    // --- sla_policy_versions ------------------------------------------
    await queryRunner.createTable(
      new Table({
        name: "sla_policy_versions",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "sla_policy_id", type: "varchar", length: "36" },
          { name: "version_number", type: "int" },
          { name: "business_calendar_id", type: "varchar", length: "36", isNullable: true },
          { name: "calculation_mode", type: "varchar", default: "'24x7'" },
          { name: "is_current", type: bool, default: boolTrue },
          { name: "effective_from", type: ts },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
        uniques: [{ name: "UQ_sla_policy_version", columnNames: ["sla_policy_id", "version_number"] }],
      }),
    );
    await queryRunner.createForeignKeys("sla_policy_versions", [
      new TableForeignKey({
        columnNames: ["sla_policy_id"],
        referencedTableName: "sla_policies",
        referencedColumnNames: ["id"],
        onDelete: "CASCADE",
      }),
      new TableForeignKey({
        columnNames: ["business_calendar_id"],
        referencedTableName: "business_calendars",
        referencedColumnNames: ["id"],
        onDelete: "SET NULL",
      }),
    ]);

    // --- sla_policy_rules ------------------------------------------------
    await queryRunner.createTable(
      new Table({
        name: "sla_policy_rules",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "sla_policy_version_id", type: "varchar", length: "36" },
          { name: "priority_id", type: "varchar", length: "36" },
          { name: "response_time_minutes", type: "int" },
          { name: "resolution_time_minutes", type: "int" },
          { name: "warning_threshold_percent", type: "int", isNullable: true },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
        uniques: [{ name: "UQ_sla_policy_rule_priority", columnNames: ["sla_policy_version_id", "priority_id"] }],
      }),
    );
    await queryRunner.createForeignKeys("sla_policy_rules", [
      new TableForeignKey({
        columnNames: ["sla_policy_version_id"],
        referencedTableName: "sla_policy_versions",
        referencedColumnNames: ["id"],
        onDelete: "CASCADE",
      }),
      new TableForeignKey({
        columnNames: ["priority_id"],
        referencedTableName: "priorities",
        referencedColumnNames: ["id"],
        onDelete: restrict,
      }),
    ]);

    // --- escalation_rules ------------------------------------------------
    await queryRunner.createTable(
      new Table({
        name: "escalation_rules",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "name", type: "varchar" },
          { name: "description", type: "varchar", isNullable: true },
          { name: "sla_policy_id", type: "varchar", length: "36", isNullable: true },
          { name: "trigger_type", type: "varchar" },
          { name: "breach_duration_minutes", type: "int", isNullable: true },
          { name: "from_support_level_id", type: "varchar", length: "36", isNullable: true },
          { name: "target_support_group_id", type: "varchar", length: "36" },
          { name: "notify_emails", type: "varchar", isNullable: true },
          { name: "is_active", type: bool, default: boolTrue },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
          { name: "updated_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
      }),
    );
    await queryRunner.createForeignKeys("escalation_rules", [
      new TableForeignKey({
        columnNames: ["sla_policy_id"],
        referencedTableName: "sla_policies",
        referencedColumnNames: ["id"],
        onDelete: "SET NULL",
      }),
      new TableForeignKey({
        columnNames: ["from_support_level_id"],
        referencedTableName: "support_levels",
        referencedColumnNames: ["id"],
        onDelete: "SET NULL",
      }),
      new TableForeignKey({
        columnNames: ["target_support_group_id"],
        referencedTableName: "support_groups",
        referencedColumnNames: ["id"],
        onDelete: restrict,
      }),
    ]);

    // --- sla_instance_index (development plan §1.2 — no FKs, see doc comment) ---
    await queryRunner.createTable(
      new Table({
        name: "sla_instance_index",
        columns: [
          { name: "sla_instance_id", type: "varchar", length: "36", isPrimary: true },
          { name: "ticket_id", type: "varchar", length: "36" },
          { name: "ticket_number", type: "varchar" },
          { name: "customer_id", type: "varchar", length: "36" },
          { name: "customer_name", type: "varchar" },
          { name: "sla_policy_id", type: "varchar", length: "36" },
          { name: "sla_policy_version_id", type: "varchar", length: "36" },
          { name: "priority_id", type: "varchar", length: "36" },
          { name: "priority_code", type: "varchar" },
          { name: "response_state", type: "varchar" },
          { name: "resolution_state", type: "varchar" },
          { name: "response_due_at", type: ts, isNullable: true },
          { name: "resolution_due_at", type: ts, isNullable: true },
          { name: "is_active", type: bool, default: boolTrue },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
          { name: "updated_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
        indices: [
          { name: "IDX_sla_instance_index_ticket", columnNames: ["ticket_id"] },
          { name: "IDX_sla_instance_index_customer", columnNames: ["customer_id"] },
        ],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("sla_instance_index");
    await queryRunner.dropTable("escalation_rules");
    await queryRunner.dropTable("sla_policy_rules");
    await queryRunner.dropTable("sla_policy_versions");
    await queryRunner.dropTable("sla_policies");
    await queryRunner.dropTable("business_calendar_holidays");
    await queryRunner.dropTable("business_calendar_hours");
    await queryRunner.dropTable("business_calendars");
    await queryRunner.dropTable("support_group_members");
    await queryRunner.dropTable("support_groups");
    await queryRunner.dropTable("support_levels");
  }
}
