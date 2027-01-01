# Integration test suite (Sprint 10)

`npm test` (jest.config.js) is fast and needs no database — it's the unit
suite plus the two pre-existing app-shape tests, safe to run anywhere.

**This directory needs a real, already-migrated-and-seeded database.** It
runs the actual Express app in-process (supertest, same pattern as
`test/health.test.ts`) against whatever engine `backend/.env` points at,
walking the same lifecycle every prior sprint verified by hand with curl or
Playwright: tenant provisioning, ticket creation with a real file
attachment, assignment, status/priority/severity changes, the
public-comment vs. internal-note privacy boundary, reports + CSV export,
the audit trail, RBAC enforcement (granular per-action permissions, not
just hidden UI), and a set of security probes (auth bypass, forged/expired/
`alg:none` JWTs, SQL-injection-shaped input, XSS-shaped input, rate
limiting).

## Running it locally

```bash
# 1. Point backend/.env at a real, running database (any of the three —
#    see the repo root's docker-compose.yml for a one-command Postgres/
#    MySQL/MSSQL sandbox).
npm run migration:run
npm run seed

# 2. Run the suite.
npm run test:integration
```

Uses `jest.integration.config.js` + `test/setup-env.integration.ts` — unlike
the default suite's `test/setup-env.ts`, this does **not** stub fake DB_*
values, so it genuinely exercises whatever `backend/.env` (or the
environment CI exported) points at. Re-run against a different engine by
switching `backend/.env`'s `DB_ENGINE`/`DB_PORT`/credentials and repeating
step 1 — the same "swap the .env, re-migrate, re-seed" workflow every prior
sprint's own manual verification pass used.

## What it leaves behind

Each run provisions its own disposable, uniquely-coded tenant customer
(`S10IT...`, `S10RBAC...`, `S10XSS...`) and deactivates it in an `afterAll`
— `customers.service.ts`'s `remove()` deliberately refuses to delete a
successfully-provisioned tenant (development plan §7, Sprint 3), so a
disposable customer stays around, inactive, the same way Sprint 6 left its
own `S6WALK` verification tenant in place on purpose. This is a non-issue
in CI (each workflow run gets fresh, throwaway service containers) and a
minor, expected accumulation in a long-lived local sandbox.

## CI

`backend-ci.yml` runs this suite against Postgres, MySQL, **and MSSQL** on
every push (right after its existing migrate + seed + seed-is-idempotent
steps) — closing, for good, the "MSSQL functional verification remains
open" gap every one of Sprints 7-9's own log entries called out. Before
Sprint 10, that gap could only be closed by someone manually running
scripts against a real MSSQL server; now every future push checks all
three engines the same way, automatically.
