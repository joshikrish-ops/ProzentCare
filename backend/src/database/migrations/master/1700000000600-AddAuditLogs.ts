import { MigrationInterface, QueryRunner, Table, TableIndex } from "typeorm";
import { datetimeType, finePrecision, currentTimestampDefault } from "../../migration-utils";

/**
 * Sprint 9's master-store cross-cutting audit trail (PRD §33) — see
 * `entities/master/AuditLog.ts`'s doc comment for exactly which events
 * land here versus the tenant-scoped `audit_logs` table Sprint 6 already
 * added (`AddTicketProcessing`). Uses only the `datetimeType`/
 * `finePrecision` helpers already proven against every engine in every
 * prior sprint — no new column type this table needs (no boolean column
 * here, unlike `AddNotifications`), so no new portability risk expected.
 */
export class AddAuditLogs1700000000600 implements MigrationInterface {
  name = "AddAuditLogs1700000000600";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const ts = datetimeType(queryRunner);
    const finePrec = finePrecision(queryRunner);

    await queryRunner.createTable(
      new Table({
        name: "audit_logs",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "user_id", type: "varchar", length: "36", isNullable: true },
          { name: "user_name", type: "varchar", isNullable: true },
          { name: "user_email", type: "varchar", isNullable: true },
          { name: "action", type: "varchar" },
          { name: "entity_type", type: "varchar" },
          { name: "entity_id", type: "varchar", length: "36", isNullable: true },
          { name: "old_value", type: "text", isNullable: true },
          { name: "new_value", type: "text", isNullable: true },
          { name: "ip_address", type: "varchar", length: "64", isNullable: true },
          { name: "user_agent", type: "varchar", length: "500", isNullable: true },
          { name: "created_at", type: ts, precision: finePrec, default: currentTimestampDefault(finePrec) },
        ],
      }),
    );

    // The Audit Viewer's two default access patterns: "everything for this
    // user" and "everything of this kind, most recent first" — a composite
    // index on (entity_type, created_at) covers the second and lets the
    // first fall back to a user_id-only scan, which this table's expected
    // volume (admin/login events only, not every ticket mutation) doesn't
    // need its own index for.
    await queryRunner.createIndex(
      "audit_logs",
      new TableIndex({ name: "IDX_audit_logs_entity_type_created", columnNames: ["entity_type", "created_at"] }),
    );
    await queryRunner.createIndex("audit_logs", new TableIndex({ name: "IDX_audit_logs_user_id", columnNames: ["user_id"] }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("audit_logs");
  }
}
