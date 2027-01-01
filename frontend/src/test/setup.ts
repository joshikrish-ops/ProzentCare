import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

/**
 * @testing-library/react auto-registers this afterEach only when it can see
 * a GLOBAL `afterEach` (i.e. `test.globals: true`). vitest.config.ts
 * deliberately runs with `globals: false` (see its own comment — keeping
 * "vitest/globals" out of the app's tsconfig, which `tsc -b` also compiles
 * against), so cleanup has to be wired up explicitly here instead; without
 * it, every render in a test file after the first would leak into the
 * next test's DOM (which is exactly what surfaced as spurious
 * "found multiple elements" failures when this was missing).
 */
afterEach(() => {
  cleanup();
});
