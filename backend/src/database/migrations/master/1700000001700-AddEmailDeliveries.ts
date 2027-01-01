import { MigrationInterface, QueryRunner, Table, TableIndex } from "typeorm";
import { currentTimestampDefault, datetimeType, finePrecision } from "../../migration-utils";

/** PRD §73/§74 — email delivery status, retry and duplicate protection. */
export class AddEmailDeliveries1700000001700 implements MigrationInterface {
  name = "AddEmailDeliveries1700000001700";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const ts = datetimeType(queryRunner);
    const precision = finePrecision(queryRunner);
    const stamp = (name: string) => ({ name, type: ts, precision, default: currentTimestampDefault(precision) });

    await queryRunner.createTable(
      new Table({
        name: "email_deliveries",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "channel", type: "varchar", length: "20" },
          { name: "recipient", type: "varchar" },
          { name: "subject", type: "varchar" },
          { name: "body_html", type: "text", isNullable: true },
          { name: "body_text", type: "text", isNullable: true },
          { name: "dedupe_key", type: "varchar", length: "64" },
          { name: "status", type: "varchar", length: "20" },
          { name: "attempts", type: "int", default: 0 },
          { name: "last_error", type: "varchar", isNullable: true },
          { name: "next_attempt_at", type: ts, isNullable: true },
          { name: "sent_at", type: ts, isNullable: true },
          stamp("created_at"),
          stamp("updated_at"),
        ],
      }),
    );
    await queryRunner.createIndex("email_deliveries", new TableIndex({ name: "idx_email_deliveries_dedupe", columnNames: ["dedupe_key"] }));
    await queryRunner.createIndex("email_deliveries", new TableIndex({ name: "idx_email_deliveries_status", columnNames: ["status"] }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("email_deliveries");
  }
}
