import { MigrationInterface, QueryRunner, Table, TableIndex } from "typeorm";
import { datetimeType, finePrecision, currentTimestampDefault } from "../../migration-utils";

/**
 * PRD gap-fix (§31/§36 "Configurable templates") — see
 * `claude/ProzentCare_PRD_Gap_Analysis.md` gap #5. `varchar`/`text` columns
 * need no engine-specific helper, but `created_at`/`updated_at` do — same
 * `datetimeType()`/`finePrecision()` treatment as `AddAuditLogs`'s
 * `created_at`, so this table's timestamps are portable to MSSQL too.
 */
export class AddEmailTemplates1700000000900 implements MigrationInterface {
  name = "AddEmailTemplates1700000000900";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const ts = datetimeType(queryRunner);
    const finePrec = finePrecision(queryRunner);

    await queryRunner.createTable(
      new Table({
        name: "email_templates",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "event", type: "varchar" },
          { name: "subject", type: "varchar" },
          { name: "body_html", type: "text" },
          { name: "body_text", type: "text" },
          { name: "updated_by_name", type: "varchar", isNullable: true },
          { name: "created_at", type: ts, precision: finePrec, default: currentTimestampDefault(finePrec) },
          { name: "updated_at", type: ts, precision: finePrec, default: currentTimestampDefault(finePrec) },
        ],
      }),
    );

    await queryRunner.createIndex(
      "email_templates",
      new TableIndex({ name: "IDX_email_templates_event", columnNames: ["event"], isUnique: true }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("email_templates");
  }
}
