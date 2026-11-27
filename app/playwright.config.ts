import { defineConfig, devices } from '@playwright/test';

/**
 * E2E suite for the offline-first kiosk (issue #08).
 *
 * Runs against the local Next.js dev server, simulating a 1024x768 tablet
 * kiosk. Tests are serial (workers: 1) because the app is a single-user
 * local-board: a shared browser profile would otherwise let one test's
 * IndexedDB state leak into the next.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  timeout: 60_000,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:3000',
    viewport: { width: 1024, height: 768 },
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
