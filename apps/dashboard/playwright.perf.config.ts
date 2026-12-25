import { defineConfig } from '@playwright/test';

// Another checkout may already serve a port: give each run its own (it never reuses a server).
const PORT = Number(process.env.E2E_PORT ?? 3102);

/**
 * The speed check: a production build without the kit, measured on a throttled phone profile
 * (`e2e/perf`). One worker and no retries, so runs never compete for the CPU and a slow page cannot pass
 * on a second try.
 */
export default defineConfig({
  testDir: 'e2e/perf',
  // Unit tests of the helpers sit next to them and run with Vitest.
  testMatch: '*.spec.ts',
  // The run against the real API has a config of its own (playwright.perf-api.config.ts).
  testIgnore: 'real-api.spec.ts',
  outputDir: 'test-results/perf',
  forbidOnly: Boolean(process.env.CI),
  workers: 1,
  retries: 0,
  timeout: 300_000,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    browserName: 'chromium',
    // Nothing but the test server resolves, so a page cannot wait on the internet during a run.
    launchOptions: { args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost'] },
  },
  webServer: {
    // CI builds in a step of its own, so a failed build shows as such and not as a server timeout.
    command: process.env.CI
      ? `pnpm start --port ${PORT}`
      : `pnpm build && pnpm start --port ${PORT}`,
    port: PORT,
    // A server already on the port may be a development or kit build, which would measure the wrong thing.
    reuseExistingServer: false,
    timeout: 240_000,
    // Empty, not unset, so a local env file cannot turn the kit on.
    // Sample data on purpose: a production server refuses to start without the API otherwise.
    env: { NEXT_PUBLIC_SHOW_KIT: '', DASHBOARD_SAMPLE_DATA: '1' },
  },
});
