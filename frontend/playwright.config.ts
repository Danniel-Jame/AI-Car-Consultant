import { defineConfig, devices } from '@playwright/test';

/**
 * Browser E2E against the local dev stack:
 * - backend  http://127.0.0.1:8000 (docker compose or uvicorn)
 * - frontend http://127.0.0.1:5173 (this config starts `vite --port 5173`)
 *
 * Consultant credentials come from the environment (seeded by
 * `python -m scripts.seed_playwright_users` in the backend repo):
 *   PLAYWRIGHT_CONSULTANT_USERNAME / PLAYWRIGHT_CONSULTANT_PASSWORD
 */
export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  fullyParallel: false,
  // The local backend runs one uvicorn worker; parallel files with live LLM
  // chat turns starve other requests and cause timeouts. Run files serially.
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.P088_BROWSER_BASE_URL || 'http://127.0.0.1:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `npx vite --port ${process.env.P088_BROWSER_PORT || '5173'} --strictPort`,
    url: process.env.P088_BROWSER_BASE_URL || 'http://127.0.0.1:5173',
    reuseExistingServer: true,
    timeout: 120_000,
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
      // mobile.spec.ts asserts phone layout; it runs only in the mobile project.
      testIgnore: /mobile\.spec\.ts/,
    },
    {
      name: 'mobile',
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
      testMatch: /mobile\.spec\.ts/,
    },
  ],
});
