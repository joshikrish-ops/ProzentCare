import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";
import { datetimeType } from "../../migration-utils";

/**
 * PRD gap-fix (§7 "Account lock after repeated failures", §9's 4-status
 * list) — see `claude/ProzentCare_PRD_Gap_Analysis.md` gap #3.
 * `failed_login_attempts`/`locked_at` back auth.service.ts's login-attempt
 * counting; "pending" itself needs no schema change (the column is already
 * a plain string with a default, not an enum type on any engine this
 * project supports — see migration-utils.ts's own notes on why status
 * columns are never created as native enums).
 */
export class AddUserAccountLockoutAndPending1700000000800 implements MigrationInterface {
  name = "AddUserAccountLockoutAndPending1700000000800";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const ts = datetimeType(queryRunner);
    await queryRunner.addColumn(
      "users",
      new TableColumn({ name: "failed_login_attempts", type: "int", default: 0 }),
    );
    await queryRunner.addColumn(
      "users",
      new TableColumn({ name: "locked_at", type: ts, isNullable: true }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn("users", "locked_at");
    await queryRunner.dropColumn("users", "failed_login_attempts");
  }
}
