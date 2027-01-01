import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * PRD gap-fix (§10): `Application` was missing the "Owner" field from the
 * PRD's own field list — see `claude/ProzentCare_PRD_Gap_Analysis.md` gap
 * #6. A plain nullable varchar, same treatment as `description`/`version`
 * on the same entity (no portability-helper needed — this isn't a
 * boolean/datetime column).
 */
export class AddApplicationOwner1700000000700 implements MigrationInterface {
  name = "AddApplicationOwner1700000000700";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      "applications",
      new TableColumn({ name: "owner", type: "varchar", isNullable: true }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn("applications", "owner");
  }
}
