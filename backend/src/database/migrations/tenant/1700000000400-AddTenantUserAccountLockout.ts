import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";
import { datetimeType } from "../../migration-utils";

/**
 * PRD gap-fix (§7 "Account lock after repeated failures") — the tenant-store
 * counterpart to master/1700000000800-AddUserAccountLockoutAndPending.ts,
 * enforced by customerAuth.service.ts's `login`. See TenantUser.ts's doc
 * comment for why this fix does NOT also extend to a "pending"/no-password
 * invite flow on the tenant side.
 */
export class AddTenantUserAccountLockout1700000000400 implements MigrationInterface {
  name = "AddTenantUserAccountLockout1700000000400";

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
