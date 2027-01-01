// Unlike test/setup-env.ts (used by the fast, DB-less `npm test` suite),
// this file deliberately does NOT stub DB_* with fake defaults. These
// tests need a REAL, already-migrated-and-seeded database, so env.ts's own
// `dotenv/config` load of backend/.env (local dev) or the environment
// variables CI already exported before this suite runs (backend-ci.yml,
// after its migration:run/seed steps) are what decide which real engine
// and database these tests hit. Only auth secrets get a safe fallback,
// purely so a from-scratch checkout with no .env yet still fails on a
// clear "connect to a database" error instead of an opaque zod one.
process.env.JWT_ACCESS_SECRET ??= "test-access-secret-please-change";
process.env.JWT_REFRESH_SECRET ??= "test-refresh-secret-please-change";
