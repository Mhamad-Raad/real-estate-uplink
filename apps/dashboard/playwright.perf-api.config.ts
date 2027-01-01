import { defineConfig } from '@playwright/test';
import { API_PORT, DASHBOARD, MAIL_FILE, MEDIA_ENV, PORT, STORAGE_PORT } from './e2e/api/setup';
import perf from './playwright.perf.config';

/**
 * The speed check against the real API on a throwaway database (apps/api/tests/e2e/serve.ts): the
 * same phone profile and limits as `playwright.perf.config.ts`, signed in as the invited owner.
 */
export default defineConfig({
  ...perf,
  testMatch: 'real-api.spec.ts',
  testIgnore: [],
  outputDir: 'test-results/perf-api',
  use: { ...perf.use, baseURL: DASHBOARD },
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
      env: {
        NEXT_PUBLIC_SHOW_KIT: '',
        ...MEDIA_ENV,
        API_PRIVATE_ORIGIN: `http://127.0.0.1:${String(API_PORT)}`,
      },
    },
  ],
});
