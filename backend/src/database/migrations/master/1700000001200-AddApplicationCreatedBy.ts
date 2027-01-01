import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * Round-2 gap-fix (Tier 3 #6): `Application` had no record of who created
 * it. A plain nullable `varchar(36)` id column — same portability treatment
 * every other id-shaped column in this codebase uses (see
 * `entities/common/UuidEntity.ts`'s doc comment: TypeORM's native `"uuid"`
 * type behaves differently per driver, so ids are always stored as
 * `varchar(36)` instead) — not a hard FK to `users`, same reasoning as
 * `Ticket.createdBy` (tenant store): the row it points at can be deleted
 * independently later, and this is a display/audit field, not a
 * referential-integrity one. Populated going forward only (from
 * `req.user.id` at creation, see `applications.service.ts`'s `create()`) —
 * existing applications keep `created_by = NULL`, matching how every other
 * "populated only going forward" column in this project's history has been
 * handled (e.g. `support_ticket_index.description_excerpt`).
 */
export class AddApplicationCreatedBy1700000001200 implements MigrationInterface {
  name = "AddApplicationCreatedBy1700000001200";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      "applications",
      new TableColumn({ name: "created_by", type: "varchar", length: "36", isNullable: true }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn("applications", "created_by");
  }
}
