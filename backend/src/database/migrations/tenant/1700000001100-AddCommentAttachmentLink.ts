import { MigrationInterface, QueryRunner, TableColumn, TableForeignKey } from "typeorm";
import { crossCascadeOnDelete } from "../../migration-utils";

/**
 * Round-2 gap-fix (Sprint 12, Tier 4 #8 "Comment-level attachments") — adds
 * a nullable `comment_id` to `ticket_attachments` so a file can optionally
 * be linked to the specific comment it was attached alongside, instead of
 * only ever being a ticket-wide attachment. Plain column, not a TypeORM
 * relation (see TicketAttachment.ts) — `uploaded_by` already established
 * the "just an id column, no ORM relation" pattern for this table, and
 * `comment_id` needs the same thing purely to avoid an extra join on every
 * `listAttachments` call.
 *
 * Intent is `onDelete: "SET NULL"` on every engine (same portable choice as
 * `categories.application_id` in master/1700000000300-AddConfigTables.ts):
 * deleting the comment (tickets.service.ts's `deleteComment`) does NOT
 * delete the file — it just reverts to being a plain ticket-level
 * attachment, since losing an uploaded file as a side effect of removing a
 * comment would be a surprising, lossy behavior nobody asked for. Postgres
 * and MySQL apply that literally. MSSQL cannot: `tickets` already reaches
 * `ticket_attachments` both directly (`ticket_attachments.ticket_id`, `ON
 * DELETE CASCADE`) and via `ticket_comments` (`ON DELETE CASCADE`, then this
 * FK), and SQL Server refuses to create a second cascading path to the same
 * descendant table ("may cause cycles or multiple cascade paths", found live
 * against the project's own remote MSSQL server in Sprint 28). See
 * `crossCascadeOnDelete()`'s doc comment in migration-utils.ts for the full
 * story — it resolves to `NO ACTION` on MSSQL, and `deleteComment` applies
 * the equivalent null-out explicitly in application code so the actual
 * behavior stays identical across all three engines regardless of which one
 * enforces it.
 */
export class AddCommentAttachmentLink1700000001100 implements MigrationInterface {
  name = "AddCommentAttachmentLink1700000001100";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      "ticket_attachments",
      new TableColumn({ name: "comment_id", type: "varchar", length: "36", isNullable: true }),
    );
    await queryRunner.createForeignKey(
      "ticket_attachments",
      new TableForeignKey({
        columnNames: ["comment_id"],
        referencedTableName: "ticket_comments",
        referencedColumnNames: ["id"],
        onDelete: crossCascadeOnDelete(queryRunner, "SET NULL"),
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("ticket_attachments");
    const fk = table?.foreignKeys.find((f) => f.columnNames.includes("comment_id"));
    if (fk) await queryRunner.dropForeignKey("ticket_attachments", fk);
    await queryRunner.dropColumn("ticket_attachments", "comment_id");
  }
}
