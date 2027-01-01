import { MigrationInterface, QueryRunner, Table, TableForeignKey } from "typeorm";

/**
 * Initial master-store schema: Roles/Permissions/RolePermissions/Users/
 * SeedTombstones (development plan §1.1, Sprint 1/2 scope).
 *
 * Portability rules this migration follows (§1.9), on purpose, not by
 * accident:
 *  - Every id is `varchar(36)` (app-generated UUID — see
 *    entities/common/UuidEntity.ts), never a native `uuid` or
 *    `uniqueidentifier` type, so the same column definition is valid on
 *    all three engines.
 *  - `CURRENT_TIMESTAMP` is the one default-value expression used for
 *    timestamp columns — it's standard SQL and behaves identically on
 *    Postgres, MySQL, and MSSQL. `updated_at`'s value on UPDATE is set by
 *    TypeORM in application code (`@UpdateDateColumn`), not by a DB
 *    trigger or an engine-specific `ON UPDATE` clause.
 *  - No stored procedures, no triggers.
 *  - Date/time columns use `datetimeType(queryRunner)`, NOT a hardcoded
 *    `"timestamp"` literal. On SQL Server, `timestamp` is not a datetime
 *    type at all — it's an auto-generated, binary row-versioning column
 *    (one per table, no default allowed), so hardcoding `type: "timestamp"`
 *    fails outright on MSSQL with "A table can only have one timestamp
 *    column." MSSQL needs `datetime2` for an actual point-in-time column;
 *    Postgres/MySQL keep using `timestamp` as before. See
 *    entities/common/columnTypes.ts for the equivalent rule applied to
 *    entity `@Column` definitions.
 *  - `onDelete` for a "block the delete while children exist" FK uses
 *    `restrictOnDelete(queryRunner)`, NOT a hardcoded `"RESTRICT"`. T-SQL's
 *    `ON DELETE` clause has no `RESTRICT` keyword at all (Postgres/MySQL
 *    both accept it) — SQL Server only understands `NO ACTION`, `CASCADE`,
 *    `SET NULL`, `SET DEFAULT`, and rejects `RESTRICT` with a syntax error.
 *    `NO ACTION` is the equivalent behavior (block the delete when
 *    referencing rows exist), so MSSQL gets that instead.
 */
function datetimeType(queryRunner: QueryRunner): "timestamp" | "datetime2" {
  return queryRunner.connection.options.type === "mssql" ? "datetime2" : "timestamp";
}

function restrictOnDelete(queryRunner: QueryRunner): "RESTRICT" | "NO ACTION" {
  return queryRunner.connection.options.type === "mssql" ? "NO ACTION" : "RESTRICT";
}

export class InitMaster1700000000000 implements MigrationInterface {
  name = "InitMaster1700000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const ts = datetimeType(queryRunner);
    const restrict = restrictOnDelete(queryRunner);

    await queryRunner.createTable(
      new Table({
        name: "roles",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "name", type: "varchar", isUnique: true },
          { name: "description", type: "varchar", length: "500", isNullable: true },
          { name: "status", type: "varchar", default: "'active'" },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
          { name: "updated_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: "permissions",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "name", type: "varchar", isUnique: true },
          { name: "description", type: "varchar", length: "500", isNullable: true },
          { name: "module", type: "varchar" },
          { name: "action", type: "varchar" },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: "role_permissions",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "role_id", type: "varchar", length: "36" },
          { name: "permission_id", type: "varchar", length: "36" },
        ],
        uniques: [{ name: "UQ_role_permission", columnNames: ["role_id", "permission_id"] }],
      }),
    );
    await queryRunner.createForeignKey(
      "role_permissions",
      new TableForeignKey({
        columnNames: ["role_id"],
        referencedTableName: "roles",
        referencedColumnNames: ["id"],
        onDelete: "CASCADE",
      }),
    );
    await queryRunner.createForeignKey(
      "role_permissions",
      new TableForeignKey({
        columnNames: ["permission_id"],
        referencedTableName: "permissions",
        referencedColumnNames: ["id"],
        onDelete: "CASCADE",
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: "users",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "role_id", type: "varchar", length: "36" },
          { name: "first_name", type: "varchar" },
          { name: "last_name", type: "varchar" },
          { name: "email", type: "varchar", isUnique: true },
          { name: "phone", type: "varchar", isNullable: true },
          { name: "password_hash", type: "varchar" },
          { name: "status", type: "varchar", default: "'active'" },
          { name: "last_login", type: ts, isNullable: true },
          { name: "token_version", type: "int", default: 0 },
          { name: "reset_token_hash", type: "varchar", length: "255", isNullable: true },
          { name: "reset_token_expires_at", type: ts, isNullable: true },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
          { name: "updated_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
      }),
    );
    await queryRunner.createForeignKey(
      "users",
      new TableForeignKey({
        columnNames: ["role_id"],
        referencedTableName: "roles",
        referencedColumnNames: ["id"],
        onDelete: restrict,
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: "seed_tombstones",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "entity_type", type: "varchar" },
          { name: "entity_key", type: "varchar" },
          { name: "deleted_by", type: "varchar", length: "36", isNullable: true },
          { name: "created_at", type: ts, default: "CURRENT_TIMESTAMP" },
        ],
        uniques: [{ name: "UQ_seed_tombstone", columnNames: ["entity_type", "entity_key"] }],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("seed_tombstones");
    await queryRunner.dropTable("users");
    await queryRunner.dropTable("role_permissions");
    await queryRunner.dropTable("permissions");
    await queryRunner.dropTable("roles");
  }
}
