import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";
import { datetimeType } from "../../migration-utils";

/**
 * Phase 1 PRD §64.2-§64.4 / §67 / §68 — technical context, business context,
 * resolution, closure and reopen fields. All nullable, so existing tickets
 * need no backfill. Run `runTenantMigrations` for already-provisioned tenants.
 */
export class AddResolutionAndContextFields1700000001300 implements MigrationInterface {
  name = "AddResolutionAndContextFields1700000001300";

  private columns(queryRunner: QueryRunner): TableColumn[] {
    const datetime = datetimeType(queryRunner);
    const text = (name: string) => new TableColumn({ name, type: "text", isNullable: true });
    const str = (name: string, length?: string) => new TableColumn({ name, type: "varchar", length, isNullable: true });

    return [
      str("api_reference"),
      str("database_reference"),
      text("error_message"),
      text("log_reference"),
      str("business_process"),
      str("desired_resolution_date", "10"),
      text("resolution_summary"),
      text("root_cause"),
      text("corrective_action"),
      text("workaround"),
      str("resolution_version"),
      str("resolved_by", "36"),
      str("customer_verification", "20"),
      str("closure_reason"),
      str("closed_by", "36"),
      str("reopen_reason"),
      new TableColumn({ name: "reopened_at", type: datetime, isNullable: true }),
    ];
  }

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumns("tickets", this.columns(queryRunner));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumns(
      "tickets",
      this.columns(queryRunner).map((c) => c.name),
    );
  }
}
