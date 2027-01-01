import { env } from "../../config/env";

/**
 * Portable "date + time" column type for a plain `@Column`.
 *
 * `@CreateDateColumn`/`@UpdateDateColumn` already pick the correct native
 * type per driver automatically (TypeORM maps them to `datetime` on MSSQL,
 * `timestamp` on Postgres/MySQL) — this constant matches that behavior for
 * the handful of nullable date/time columns that can't use those decorators
 * (a login timestamp, a token-expiry timestamp, etc).
 *
 * Why this is needed at all: SQL Server's `timestamp` type is NOT a
 * datetime type. It's an auto-generated, binary row-versioning column —
 * unique per table, no default allowed, not settable by the application.
 * TypeORM's generic `"timestamp"` `ColumnType` maps straight through to
 * that SQL Server type name, so a `@Column({ type: "timestamp" })` that
 * works fine on Postgres/MySQL fails outright on MSSQL with
 * "A table can only have one timestamp column." Use `datetime2` there
 * instead. See the matching helper in the InitMaster migration for the
 * hand-written-SQL equivalent of this same rule.
 */
export const DATETIME_COLUMN_TYPE = env.DB_ENGINE === "mssql" ? "datetime2" : "timestamp";

/**
 * Entity-decorator counterpart to migration-utils.ts's `finePrecision()` —
 * same reasoning, same value, kept in sync by hand since entity decorators
 * run at import time (no `QueryRunner` available) while the migration helper
 * runs against one. `undefined` on Postgres/MSSQL leaves `@CreateDateColumn`
 * precision unset, matching their already-sufficient defaults (Postgres:
 * microseconds with no digits declared; MSSQL's `datetime2`: 100ns/7
 * digits) — only MySQL's `timestamp` needs the explicit digit count.
 */
export const FINE_DATETIME_PRECISION = env.DB_ENGINE === "mysql" ? 3 : undefined;

/**
 * Portable `onDelete` value for a "block the delete while children exist"
 * relation (`@ManyToOne(..., { onDelete: RESTRICT_ON_DELETE })`).
 *
 * T-SQL's `ON DELETE` clause has no `RESTRICT` keyword at all — Postgres
 * and MySQL both accept it, but SQL Server only understands `NO ACTION`,
 * `CASCADE`, `SET NULL`, `SET DEFAULT`, and rejects `RESTRICT` with a
 * syntax error. `NO ACTION` is the equivalent behavior there (block the
 * delete when referencing rows exist), so MSSQL gets that instead. See the
 * matching helper in the InitMaster migration for the hand-written-SQL
 * equivalent of this same rule.
 */
export const RESTRICT_ON_DELETE = env.DB_ENGINE === "mssql" ? "NO ACTION" : "RESTRICT";

/**
 * Entity-decorator counterpart to migration-utils.ts's `crossCascadeOnDelete()`
 * — same reasoning (SQL Server refuses a FOREIGN KEY carrying a cascading
 * action when it would create a second cascade path to the same descendant
 * table from a shared ancestor — error 1785, "multiple cascade paths"), same
 * resolution, but computed at entity-decorator import time from
 * `env.DB_ENGINE` instead of from a `QueryRunner`, for the same reason
 * `RESTRICT_ON_DELETE` above is. Pass the relation's intended cascading
 * behavior as `desired` (`"SET NULL"` or `"CASCADE"`) — resolves to it
 * everywhere but MSSQL, where it resolves to `"NO ACTION"`. Found live
 * against the project's own remote MSSQL server (Sprint 28) on
 * `TicketEscalation.slaInstance`'s relation, which shares the same shape as
 * the hand-written migration FK it decorates.
 */
export function crossCascadeOnDelete(desired: "SET NULL" | "CASCADE"): "SET NULL" | "CASCADE" | "NO ACTION" {
  return env.DB_ENGINE === "mssql" ? "NO ACTION" : desired;
}
