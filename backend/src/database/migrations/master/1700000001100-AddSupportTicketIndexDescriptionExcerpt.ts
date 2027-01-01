import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * Round-2 gap-fix (Tier 4 #10 — PRD §32 "Global search: Ticket Number,
 * Summary, Description"). `support_ticket_index` already backs global
 * search and the Ticket Queue (see SupportTicketIndex.ts's own doc comment
 * for why this denormalized master-store table exists at all), but never
 * carried the ticket's Description — a deliberate Phase 1 simplification
 * per the Round 2 gap analysis ("matching it would mean fanning a text
 * search out across every tenant database"), now closed by carrying just a
 * capped excerpt instead of the full field.
 *
 * A plain nullable `text` column — no portability helper needed (this isn't
 * a boolean/datetime column; see migration-utils.ts for which types do).
 * Nullable because every row created before this migration predates the
 * column, and `supportTicketIndex.service.ts` (its only writer) is the
 * thing that populates it going forward, not a backfill here: unlike the
 * `Role.isSystem` backfill (same store, one query), backfilling this column
 * for every pre-existing ticket would mean reading each ticket's
 * description out of its own tenant store — a cross-store batch job this
 * sprint didn't scope. An existing ticket's excerpt stays null (so its
 * description isn't searchable) until its own description is next edited,
 * which re-syncs the index — see tickets.service.ts's `updateTicketFields`.
 */
export class AddSupportTicketIndexDescriptionExcerpt1700000001100 implements MigrationInterface {
  name = "AddSupportTicketIndexDescriptionExcerpt1700000001100";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      "support_ticket_index",
      new TableColumn({ name: "description_excerpt", type: "text", isNullable: true }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn("support_ticket_index", "description_excerpt");
  }
}
