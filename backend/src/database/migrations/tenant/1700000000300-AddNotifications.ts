import { MigrationInterface, QueryRunner, Table, TableIndex } from "typeorm";
import { booleanDefault, booleanType, datetimeType, finePrecision, currentTimestampDefault } from "../../migration-utils";

/**
 * Sprint 8's tenant-store table — the customer-portal counterpart to
 * `AddNotifications1700000000500` under `migrations/master`: one
 * `notifications` row per in-app notification shown to a `TenantUser`. See
 * `entities/tenant/Notification.ts`'s doc comment for why this is
 * tenant-scoped, same as `ticket_comments`/`audit_logs`.
 *
 * Runs against every customer's own schema/database exactly like
 * `AddTicketProcessing1700000000200` — see that file's doc comment for
 * how/when. An existing, already-provisioned tenant needs
 * `scripts/runTenantMigrations.ts` re-run to pick this up (development
 * plan's "new module ships with its tenant-retrofit path" rule) — a
 * brand-new customer created after this lands gets it automatically, as
 * part of `provisionTenant()`'s normal `runMigrations()` call.
 */
export class AddNotifications1700000000300 implements MigrationInterface {
  name = "AddNotifications1700000000300";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const ts = datetimeType(queryRunner);
    const boolType = booleanType(queryRunner);
    const falseDefault = booleanDefault(queryRunner, false);
    const finePrec = finePrecision(queryRunner);

    await queryRunner.createTable(
      new Table({
        name: "notifications",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "recipient_id", type: "varchar", length: "36" },
          { name: "type", type: "varchar" },
          { name: "title", type: "varchar" },
          { name: "message", type: "text" },
          { name: "ticket_id", type: "varchar", length: "36", isNullable: true },
          { name: "ticket_number", type: "varchar", isNullable: true },
          { name: "is_read", type: boolType, default: falseDefault },
          { name: "read_at", type: ts, isNullable: true },
          { name: "created_at", type: ts, precision: finePrec, default: currentTimestampDefault(finePrec) },
        ],
      }),
    );

    await queryRunner.createIndex(
      "notifications",
      new TableIndex({ name: "IDX_tenant_notifications_recipient_read", columnNames: ["recipient_id", "is_read"] }),
    );

    // Unlike the master table's ticket_id (a cross-store, FK-less
    // reference), this tenant's own `tickets` table is right here — a real
    // FK is possible, but deliberately NOT added: see Notification.ts's doc
    // comment — a notification should keep rendering, dead link and all,
    // rather than disappear if its ticket were ever removed.
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("notifications");
  }
}
