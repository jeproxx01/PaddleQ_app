import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The Playwright E2E suite (issue #08) lives in `e2e/` and is driven by
    // `@playwright/test`, not Vitest. Exclude it from the unit-test run.
    exclude: ['**/node_modules/**', '**/.next/**', 'e2e/**'],
  },
});
