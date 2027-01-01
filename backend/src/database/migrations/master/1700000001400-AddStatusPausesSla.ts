import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";
import { booleanDefault, booleanType } from "../../migration-utils";

/**
 * Sprint 22 (SLA Lifecycle, development plan §1.3) — `statuses` had no flag
 * telling the SLA engine which statuses freeze a ticket's SLA clock (e.g.
 * "Pending Customer"). Same `booleanType()`/`booleanDefault()` portability
 * treatment as `is_initial`/`is_resolved`/`is_closed` (`AddConfigTables`)
 * needed for MSSQL — see `migration-utils.ts`'s doc comment. Defaults to
 * `false` for every existing status; an admin opts specific statuses in via
 * the Statuses config screen (see `entities/master/Status.ts`'s doc
 * comment on `pausesSla`).
 */
export class AddStatusPausesSla1700000001400 implements MigrationInterface {
  name = "AddStatusPausesSla1700000001400";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const bool = booleanType(queryRunner);
    const boolFalse = booleanDefault(queryRunner, false);

    await queryRunner.addColumn(
      "statuses",
      new TableColumn({ name: "pauses_sla", type: bool, default: boolFalse }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn("statuses", "pauses_sla");
  }
}
