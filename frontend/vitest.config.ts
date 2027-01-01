import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

/**
 * Sprint 10: the frontend had zero test tooling before this — every prior
 * sprint's "verified" claim rested entirely on manual Playwright passes.
 * This is deliberately a separate config from vite.config.ts (import
 * ordering/plugins occasionally diverge between "build my app" and "run my
 * tests" configs; keeping them apart avoids one having to compromise for
 * the other) rather than merging test options into it.
 */
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    // Deliberately false: `globals: true` would need "vitest/globals" added
    // to the app's tsconfig types, which `tsc -b` (part of `npm run build`)
    // also compiles against — every test file imports describe/it/expect/
    // vi/etc. from "vitest" explicitly instead, so the production build's
    // type-checking config never has to know tests exist.
    globals: false,
    setupFiles: ["./src/test/setup.ts"],
    css: false,
  },
});
