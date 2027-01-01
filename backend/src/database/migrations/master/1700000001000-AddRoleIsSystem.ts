import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";
import { booleanDefault, booleanType } from "../../migration-utils";

/**
 * Role & Permission Management gap-fix — `roles.routes.ts` used to be
 * read-only (list roles, list permissions, nothing to actually change one);
 * the only way to grant a newly-added permission to an existing role was a
 * direct database edit. This adds the one new column the write side needs.
 *
 * `is_system` marks a role this project seeds by default (Super
 * Administrator, Customer Administrator, Customer User, Support Manager,
 * Support Engineer, Read-Only User) — `roles.service.ts` uses it to block
 * renaming or deleting exactly these six. That restriction isn't just
 * defensive: `seedRolesAndPermissions.ts` finds each of them *by name* on
 * every seed run (both the "does this role already exist" check and this
 * migration's own sibling reconciliation loop), so a renamed system role
 * would cause the seed to create a duplicate under the original name the
 * next time it runs. A role created through the new admin UI is never
 * marked `is_system`, so it's always fully rename/delete-able. Super
 * Administrator gets one further restriction beyond the other five (see
 * `roles.service.ts`): its *permissions* also stay locked at "every
 * permission that exists," matching the invariant
 * `seedRolesAndPermissions.ts`'s own `grantAllPermissions` reconciliation
 * already depends on — editing it away through this same screen would risk
 * locking every admin out of the very screen that could undo the mistake.
 *
 * Defaults to `false` so this migration alone doesn't need to know which
 * existing rows are which — `seedRolesAndPermissions.ts` backfills `true`
 * onto the six known names on the very next seed run (migrations run before
 * seeding in this project's standard deploy flow), the same way it already
 * backfills newly-added permissions onto Super Administrator.
 */
export class AddRoleIsSystem1700000001000 implements MigrationInterface {
  name = "AddRoleIsSystem1700000001000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const bool = booleanType(queryRunner);
    await queryRunner.addColumn(
      "roles",
      new TableColumn({ name: "is_system", type: bool, default: booleanDefault(queryRunner, false) }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn("roles", "is_system");
  }
}
