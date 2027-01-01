/** @type {import('jest').Config} */
// Sprint 10: separate config from jest.config.js on purpose. The default
// `npm test` suite (unit tests + the two pre-existing app-shape tests) runs
// with no database at all, so it stays safe to run in any environment,
// including as a pre-commit-style gate. This suite is the opposite: every
// file under test/integration hits a REAL, already-migrated-and-seeded
// database through the actual Express app (development plan §1.9 — the
// same "verify against a real engine" discipline every prior sprint's
// manual curl/Playwright pass used, now committed as a repeatable jest
// suite instead of a one-off script). See test/integration/README.md for
// how to point it at Postgres, MySQL, or MSSQL, and backend-ci.yml for how
// CI runs it against all three automatically.
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  rootDir: ".",
  testMatch: ["<rootDir>/test/integration/**/*.test.ts"],
  setupFiles: ["<rootDir>/test/setup-env.integration.ts"],
  // Every file in this suite talks to the same live master store and
  // provisions its own disposable customer/tenant fixtures — running them
  // concurrently would race shared master-store tables (roles, config,
  // the ticket-number counter). One worker keeps files strictly sequential.
  maxWorkers: 1,
  // 30s is plenty for a local database, but provisioning a tenant store
  // (every tenant migration, one round-trip per statement) can take far
  // longer against a remote server such as the project's MSSQL host. A
  // timed-out hook keeps provisioning in the background while the next
  // suite starts its own, and overlapping DDL there deadlocks. Override per
  // run, e.g. `set JEST_TIMEOUT_MS=300000` (cmd) or
  // `$env:JEST_TIMEOUT_MS=300000` (PowerShell); unset keeps 30s.
  testTimeout: Number(process.env.JEST_TIMEOUT_MS) || 30_000,
};
