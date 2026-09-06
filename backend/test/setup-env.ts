// Minimal env so config/env.ts's zod validation passes when tests import
// modules that transitively import it (e.g. app.ts), without needing a
// real database for tests that don't touch one.
process.env.DB_ENGINE ??= "postgres";
process.env.DB_HOST ??= "localhost";
process.env.DB_PORT ??= "5432";
process.env.DB_USERNAME ??= "test";
process.env.DB_PASSWORD ??= "test";
process.env.DB_DATABASE ??= "prozentcare_test";
process.env.JWT_ACCESS_SECRET ??= "test-access-secret-please-change";
process.env.JWT_REFRESH_SECRET ??= "test-refresh-secret-please-change";
