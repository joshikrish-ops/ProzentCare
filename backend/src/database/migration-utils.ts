import { QueryRunner } from "typeorm";

/**
 * Shared helpers for hand-written migrations (both `migrations/master` and
 * `migrations/tenant`) that need one of the two engine-specific corrections
 * discovered while building this schema (development plan §1.9):
 *
 *  - SQL Server's `timestamp` type is NOT a datetime type — it's an
 *    auto-generated, binary row-versioning column (one per table, no
 *    default allowed). A hand-written `type: "timestamp"` column fails
 *    outright on MSSQL with "A table can only have one timestamp column."
 *    Use `datetimeType(queryRunner)` for any date/time column instead —
 *    it resolves to `datetime2` on MSSQL, `timestamp` everywhere else.
 *  - T-SQL's `ON DELETE` clause has no `RESTRICT` keyword at all
 *    (Postgres/MySQL both accept it) — SQL Server only understands
 *    `NO ACTION`, `CASCADE`, `SET NULL`, `SET DEFAULT`, and rejects
 *    `RESTRICT` with a syntax error. Use `restrictOnDelete(queryRunner)`
 *    for a "block the delete while children exist" foreign key — it
 *    resolves to `NO ACTION` (the equivalent behavior) on MSSQL,
 *    `RESTRICT` everywhere else.
 *  - `Table`/`TableColumn`'s `type` string is fed straight into raw DDL —
 *    it is NOT translated the way an entity's `@Column` type is at
 *    runtime, so a hand-written migration has to name each engine's real
 *    type. SQL Server has no `"boolean"` type at all (its driver's
 *    `supportedDataTypes` list doesn't include it — only `"bit"` does);
 *    Postgres and MySQL both accept `"boolean"` directly (MySQL treats it
 *    as a synonym for `tinyint(1)`). Use `booleanType(queryRunner)` for any
 *    hand-written boolean column (found while adding
 *    `statuses.is_initial/is_resolved/is_closed` in Sprint 4 — the
 *    migration failed on MSSQL with an unsupported column type before this
 *    existed).
 *  - `Table`/`TableColumn`'s `default` is *also* fed straight into raw DDL
 *    as a bare string (`SqlServerQueryRunner.buildCreateColumnSql` does
 *    `` `DEFAULT ${column.default}` `` with no normalization at all — that
 *    normalization only exists for the entity/`@Column` metadata path, via
 *    `SqlServerDriver.normalizeDefault()`, which a raw `new Table(...)`
 *    migration never goes through). Passing a JS boolean literal
 *    (`default: false`) therefore gets template-interpolated into the SQL
 *    as the bare identifier `false` — valid on Postgres/MySQL (both have a
 *    `FALSE`/`TRUE` keyword), but SQL Server has no such keyword and
 *    rejects it with "The name 'false' is not permitted in this context."
 *    Use `booleanDefault(queryRunner, value)` for a hand-written boolean
 *    column's default instead of a raw JS boolean — it resolves to
 *    `"0"`/`"1"` on MSSQL, `"false"`/`"true"` everywhere else (found via a
 *    live MSSQL run of `AddConfigTables` — the exact same
 *    `statuses.is_initial/is_resolved/is_closed` columns `booleanType()`
 *    above already fixed the *type* for, but whose `default: false` was
 *    never actually exercised against MSSQL until now).
 *
 * See entities/common/columnTypes.ts for the equivalent constants applied
 * to entity `@Column`/`@ManyToOne` definitions (those are resolved from
 * `env.DB_ENGINE` at import time instead, since entity decorators run
 * before any `QueryRunner` exists).
 */
export function datetimeType(queryRunner: QueryRunner): "timestamp" | "datetime2" {
  return queryRunner.connection.options.type === "mssql" ? "datetime2" : "timestamp";
}

export function restrictOnDelete(queryRunner: QueryRunner): "RESTRICT" | "NO ACTION" {
  return queryRunner.connection.options.type === "mssql" ? "NO ACTION" : "RESTRICT";
}

export function booleanType(queryRunner: QueryRunner): "boolean" | "bit" {
  return queryRunner.connection.options.type === "mssql" ? "bit" : "boolean";
}

/**
 * Engine-correct SQL literal for a hand-written `booleanType()` column's
 * `default` — see the module doc comment above for why a raw JS boolean
 * (`default: false`) breaks on MSSQL specifically.
 */
export function booleanDefault(queryRunner: QueryRunner, value: boolean): "0" | "1" | "false" | "true" {
  if (queryRunner.connection.options.type === "mssql") {
    return value ? "1" : "0";
  }
  return value ? "true" : "false";
}

/**
 * Fractional-seconds precision for a hand-written `datetimeType()` column
 * where two rows can be written milliseconds apart within the same request
 * and still need to sort deterministically by `created_at` — ticket_history
 * ("created" + "attachment_uploaded" written back-to-back in one
 * POST /tickets call) and ticket_attachments (multiple files in one
 * upload). Postgres's `timestamp` already stores microsecond precision with
 * no digits specified, and MSSQL's `datetime2` defaults to 100ns precision
 * (7 digits) — only MySQL's `timestamp`/`datetime` default to whole-second
 * precision (found during Sprint 5's own MySQL regression pass: a ticket's
 * "created" and "attachment_uploaded" history rows, inserted milliseconds
 * apart, came back tied on `created_at` and in the wrong order on
 * `ORDER BY created_at ASC`). `undefined` on the other two engines leaves
 * the column's `precision` unset, matching their already-sufficient
 * defaults instead of overriding them.
 */
export function finePrecision(queryRunner: QueryRunner): number | undefined {
  return queryRunner.connection.options.type === "mysql" ? 3 : undefined;
}

/**
 * SQL Server refuses to create a FOREIGN KEY carrying a cascading action
 * (`CASCADE`, `SET NULL`, `SET DEFAULT`) whenever doing so would give some
 * ancestor table two different cascade paths down to the same descendant
 * table — error 1785 ("... may cause cycles or multiple cascade paths..."),
 * wrapped by the generic 1750 "Could not create constraint or index. See
 * previous errors." Postgres and MySQL have no such restriction. Found live
 * against the project's own remote MSSQL server (Sprint 28's tenant
 * migration catch-up run for tenant TNB-01, on
 * `migrations/tenant/1700000001100-AddCommentAttachmentLink.ts`'s
 * `ticket_attachments.comment_id -> ticket_comments.id ON DELETE SET NULL`):
 * `tickets` already reaches `ticket_attachments` two ways — directly
 * (`ticket_attachments.ticket_id`, `ON DELETE CASCADE`) and via
 * `ticket_comments` (`ticket_comments.ticket_id`, `ON DELETE CASCADE`, then
 * `ticket_attachments.comment_id`, `ON DELETE SET NULL`) — which Postgres
 * and MySQL applied without complaint (already live there since Sprint 12)
 * but MSSQL rejects outright when the FK is actually created against it.
 * Use `crossCascadeOnDelete(queryRunner, desired)` for a FK whose target
 * table is itself already reachable by another cascading FK from a shared
 * ancestor — it resolves to `desired` everywhere but MSSQL, where it
 * resolves to `NO ACTION`; the equivalent behavior must then be applied
 * explicitly in application code instead of relying on the database to
 * cascade it (see tickets.service.ts's `deleteComment`).
 */
export function crossCascadeOnDelete(
  queryRunner: QueryRunner,
  desired: "SET NULL" | "CASCADE",
): "SET NULL" | "CASCADE" | "NO ACTION" {
  return queryRunner.connection.options.type === "mssql" ? "NO ACTION" : desired;
}

/**
 * Default expression for a `datetimeType()` column that also carries
 * `finePrecision()`. Real MySQL (unlike MariaDB) rejects
 * `timestamp(3) DEFAULT CURRENT_TIMESTAMP` with "Invalid default value" —
 * the default's fractional precision must match the column's, i.e.
 * `CURRENT_TIMESTAMP(3)`. With no precision (Postgres, MSSQL) it stays the
 * plain `CURRENT_TIMESTAMP`.
 */
export function currentTimestampDefault(precision: number | undefined): string {
  return precision === undefined ? "CURRENT_TIMESTAMP" : `CURRENT_TIMESTAMP(${precision})`;
}
