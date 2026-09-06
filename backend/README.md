# ProzentCare Backend

Phase 1 status: **Sprint 1 (Foundation) + Sprint 2 (Authentication & RBAC)** are implemented and verified end-to-end. See `../ProzentCare_Development_Plan.md` for the full sprint plan and the architecture decisions this code follows.

## What's here

- Express + TypeORM, TypeScript, portable across **PostgreSQL, MySQL, and MSSQL** via `DB_ENGINE` (see `src/database/data-source.ts` and `src/config/env.ts`).
- The master store: Roles, Permissions, RolePermissions, Users (vendor-side staff only — see the note in `src/entities/master/User.ts`), and SeedTombstones.
- JWT auth (access + refresh), deny-by-default RBAC (`src/middleware/permission.middleware.ts`), granular per-action permission strings (`src/constants/permissions.ts`).
- Login, refresh, secure logout (revokes all sessions), forgot/reset password.
- A full Users module (list/paginate/search/sort, create, update, status, delete) as the reference implementation of the module template every later module follows.
- Seed data with tombstoning, so an admin's deliberate delete of a seeded role/permission survives a re-seed.
- Centralized error handling, request validation (Zod), structured logging with secret redaction, rate limiting, Swagger docs at `/api/v1/docs`.

**Not yet built** (see the development plan for sequencing): tenant store provisioning and Customer Management (Sprint 3), Applications/Config (Sprint 4), Tickets (Sprint 5+), and everything after.

## Running it locally

```bash
cp .env.example .env      # then edit DB_ENGINE/DB_* and the two JWT secrets
npm install
npm run migration:run     # creates the master-store schema
npm run seed               # seeds roles/permissions + one Super Administrator login
npm run dev
```

The seeded login is `SEED_SUPER_ADMIN_EMAIL` / `SEED_SUPER_ADMIN_PASSWORD` from `.env` (defaults: `admin@prozentcare.local` / `ChangeMe123!` — change this immediately outside a local sandbox).

Swagger UI: `http://localhost:4000/api/v1/docs`. Health check: `http://localhost:4000/health`.

### Switching database engines

Change `DB_ENGINE` in `.env` to `postgres`, `mysql`, or `mssql` and update the connection block underneath it — nothing else changes. `docker-compose.yml` at the repo root brings up all three locally if you want to verify against more than one.

This was verified by hand against a real PostgreSQL instance while building it (migration → seed → login → `/auth/me` → RBAC-denied request → refresh → logout-revokes-token → forgot/reset password), not just typechecked. The same code path should behave identically on MySQL/MSSQL because of the portability rules below — that equivalence is exactly what the CI matrix (`.github/workflows/ci.yml`) exists to keep honest as new modules are added.

## Portability rules (read before adding a module)

These aren't style preferences — each one maps to a real failure mode caught while building this scaffold:

1. **No `@PrimaryGeneratedColumn("uuid")`.** Extend `entities/common/UuidEntity.ts` instead. Native `uuid` columns behave differently enough across Postgres/MySQL/MSSQL that it's not worth relying on.
2. **Every nullable/union-typed `@Column` needs an explicit `type`.** TypeScript's decorator metadata collapses `string | null` to `Object`, which TypeORM can't map to a SQL type — this throws `DataTypeNotSupportedError` at startup, not silently.
3. **No `ILike`, and no bare `Like` for case-insensitive search.** `ILike` is Postgres-only; plain `Like`'s case sensitivity differs by engine/collation. Wrap both sides in `LOWER()` via the query builder instead (see `users.repository.ts`).
4. **`.orderBy()` takes the entity's camelCase property name, not the snake_case DB column** — TypeORM resolves it through entity metadata. A raw `WHERE` fragment is the opposite: it isn't resolved through metadata, so it needs the real column name.
5. **No stored procedures, triggers, or engine-specific SQL in migrations.** `CURRENT_TIMESTAMP` is the one default-value expression that's standard SQL across all three; anything computed on UPDATE is set by TypeORM in application code (`@UpdateDateColumn`), not a DB trigger.
6. **Run the app with `ts-node` (or compiled JS), not `tsx`, for anything that loads TypeORM entities.** `tsx`'s esbuild-based transpilation doesn't reliably emit the decorator metadata TypeORM needs to infer column types — it fails at runtime with `ColumnTypeUndefinedError` even though `tsc --noEmit` is clean. `ts-node --transpile-only` does emit it correctly (it still runs the real TypeScript compiler, just skips the type-check pass) and is what `npm run dev`/`npm run seed` use.

## Winston + colorize

`src/config/logger.ts`'s redaction step mutates the winston `info` object in place rather than rebuilding it. Winston attaches internal `Symbol.for('level')`/`Symbol.for('message')` properties to that object that `colorize()` depends on — spreading it into a new object silently drops them and `colorize()` throws a fairly opaque `TypeError`. Worth knowing if you add another custom format later.
