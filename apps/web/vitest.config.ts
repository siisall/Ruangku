import { defineConfig } from "vitest/config";

// Unit test live next to source. Playwright specs (e2e/) run with
// `pnpm test:e2e`, never under vitest
export default defineConfig({
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
