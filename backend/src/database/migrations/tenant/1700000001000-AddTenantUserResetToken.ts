import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";
import { datetimeType } from "../../migration-utils";

/**
 * Round-2 gap-fix (§8 "Forgot/reset password") — see TenantUser.ts's doc
 * comment. Adds the same `reset_token_hash`/`reset_token_expires_at` pair
 * the master `users` table already has (master/1700000000000-InitMaster.ts),
 * so customerAuth.service.ts can implement forgot/reset password using the
 * exact same hash/TTL mechanism auth.service.ts already uses for vendor
 * users, rather than inventing a second one.
 */
export class AddTenantUserResetToken1700000001000 implements MigrationInterface {
  name = "AddTenantUserResetToken1700000001000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const ts = datetimeType(queryRunner);
    await queryRunner.addColumn(
      "users",
      new TableColumn({ name: "reset_token_hash", type: "varchar", length: "255", isNullable: true }),
    );
    await queryRunner.addColumn(
      "users",
      new TableColumn({ name: "reset_token_expires_at", type: ts, isNullable: true }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn("users", "reset_token_expires_at");
    await queryRunner.dropColumn("users", "reset_token_hash");
  }
}
