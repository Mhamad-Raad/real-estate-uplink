import { defineConfig, devices } from '@playwright/test';
import { API_PORT, DASHBOARD, MAIL_FILE, MEDIA_ENV, PORT, STORAGE_PORT } from './e2e/api/setup';

// The dashboard against the real API on a throwaway database (apps/api/tests/e2e/serve.ts): sign-in,
// two-factor setup, areas, houses, their files and sign-out, through the dashboard's own
// `/v1/staff/*`. One flow, in order, on one database, so a single worker.
export default defineConfig({
  testDir: 'e2e/api',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  // The whole flow is one test: sign-in, areas and houses share one database.
  timeout: 180_000,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: DASHBOARD,
    actionTimeout: 15_000,
    trace: 'retain-on-failure',
    // The storage's certificate is made for the run.
    ignoreHTTPSErrors: true,
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: [
    {
      command: `node ../api/tests/e2e/serve.ts --port ${String(API_PORT)} --storage-port ${String(STORAGE_PORT)} --dashboard ${DASHBOARD} --mail ${MAIL_FILE}`,
      url: `http://127.0.0.1:${String(API_PORT)}/v1/docs`,
      // The database container starts first; PostGIS runs emulated on arm64.
      timeout: 300_000,
      reuseExistingServer: false,
    },
    {
      // CI builds in a step of its own.
      command: process.env.CI
        ? `pnpm start --port ${String(PORT)}`
        : `pnpm build && pnpm start --port ${String(PORT)}`,
      port: PORT,
      timeout: 240_000,
      reuseExistingServer: false,
      env: { API_PRIVATE_ORIGIN: `http://127.0.0.1:${String(API_PORT)}`, ...MEDIA_ENV },
    },
  ],
});
