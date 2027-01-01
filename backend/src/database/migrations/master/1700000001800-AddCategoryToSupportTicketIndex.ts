import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/** PRD §29 — Category filter on the Ticket Queue. Existing rows are backfilled by `runTenantMigrations`. */
export class AddCategoryToSupportTicketIndex1700000001800 implements MigrationInterface {
  name = "AddCategoryToSupportTicketIndex1700000001800";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn("support_ticket_index", new TableColumn({ name: "category_id", type: "varchar", length: "36", isNullable: true }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn("support_ticket_index", "category_id");
  }
}
