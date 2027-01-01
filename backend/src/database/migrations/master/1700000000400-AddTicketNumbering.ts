import { MigrationInterface, QueryRunner, Table } from "typeorm";
import { datetimeType } from "../../migration-utils";

/**
 * Adds the two master-store tables Sprint 5's ticket domain needs
 * (development plan §1.1/§1.9, PRD §15): `ticket_number_counters` (backs
 * the isolated numbering service — entities/master/TicketNumberCounter.ts)
 * and `support_ticket_index` (the denormalized cross-tenant projection —
 * entities/master/SupportTicketIndex.ts). Neither references the actual
 * `tickets` table, which lives in each customer's own tenant store, not
 * here — see Ticket.ts's doc comment for why that relationship is
 * app-code-only, never a DB foreign key.
 */
export class AddTicketNumbering1700000000400 implements MigrationInterface {
  name = "AddTicketNumbering1700000000400";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const ts = datetimeType(queryRunner);

    await queryRunner.createTable(
      new Table({
        name: "ticket_number_counters",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "key", type: "varchar", isUnique: true },
          { name: "last_value", type: "int", default: 0 },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
          { name: "updated_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: "support_ticket_index",
        columns: [
          { name: "ticket_id", type: "varchar", length: "36", isPrimary: true },
          { name: "ticket_number", type: "varchar", isUnique: true },
          { name: "customer_id", type: "varchar", length: "36" },
          { name: "customer_name", type: "varchar" },
          { name: "application_id", type: "varchar", length: "36" },
          { name: "application_name", type: "varchar" },
          { name: "module_id", type: "varchar", length: "36", isNullable: true },
          { name: "module_name", type: "varchar", isNullable: true },
          { name: "ticket_type_id", type: "varchar", length: "36" },
          { name: "ticket_type_name", type: "varchar" },
          { name: "priority_id", type: "varchar", length: "36" },
          { name: "priority_code", type: "varchar" },
          { name: "severity_id", type: "varchar", length: "36" },
          { name: "severity_code", type: "varchar" },
          { name: "status_id", type: "varchar", length: "36" },
          { name: "status_code", type: "varchar" },
          { name: "assignee_id", type: "varchar", length: "36", isNullable: true },
          { name: "assignee_name", type: "varchar", isNullable: true },
          { name: "summary", type: "varchar" },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
          { name: "updated_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("support_ticket_index");
    await queryRunner.dropTable("ticket_number_counters");
  }
}
