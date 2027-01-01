import { MigrationInterface, QueryRunner, Table, TableIndex } from "typeorm";
import { booleanDefault, booleanType, datetimeType, finePrecision, currentTimestampDefault } from "../../migration-utils";

/**
 * Sprint 8's master-store table (PRD §27, development plan's Sprint 8 note:
 * "notification service + email service abstraction ... in-app
 * notifications"): one `notifications` row per in-app notification shown to
 * a vendor `User`. See `entities/master/Notification.ts`'s doc comment for
 * why this is master-scoped (recipient is a master-store `User`) while the
 * ticket it's about is a denormalized, FK-less reference — same reasoning
 * as `AddTicketNumbering`'s `support_ticket_index`.
 *
 * `entities/tenant/Notification.ts` is the customer-portal counterpart;
 * see `AddNotifications1700000000300` under `migrations/tenant` for its
 * table.
 */
export class AddNotifications1700000000500 implements MigrationInterface {
  name = "AddNotifications1700000000500";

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
          { name: "customer_id", type: "varchar", length: "36", isNullable: true },
          { name: "customer_name", type: "varchar", isNullable: true },
          { name: "is_read", type: boolType, default: falseDefault },
          { name: "read_at", type: ts, isNullable: true },
          { name: "created_at", type: ts, precision: finePrec, default: currentTimestampDefault(finePrec) },
        ],
      }),
    );

    // Every unread-count/list query filters by recipient (+ is_read) first —
    // one composite index instead of two separate single-column ones.
    await queryRunner.createIndex(
      "notifications",
      new TableIndex({ name: "IDX_notifications_recipient_read", columnNames: ["recipient_id", "is_read"] }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("notifications");
  }
}
