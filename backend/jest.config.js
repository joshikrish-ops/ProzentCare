/** @type {import('jest').Config} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  rootDir: ".",
  testMatch: ["<rootDir>/test/**/*.test.ts"],
  // Sprint 10 added test/integration/*.test.ts, which needs a REAL,
  // already-migrated-and-seeded database (test/setup-env.ts's fake DB_*
  // stubs would otherwise make those tests fail here with a connection
  // error, since `**` matches subdirectories too) — that suite runs
  // separately via `npm run test:integration` / jest.integration.config.js.
  // This default `npm test` stays DB-less and fast, safe to run anywhere.
  testPathIgnorePatterns: ["<rootDir>/node_modules/", "<rootDir>/test/integration/"],
  setupFiles: ["<rootDir>/test/setup-env.ts"],
};
