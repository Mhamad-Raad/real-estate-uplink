import { defineConfig, devices } from '@playwright/test';

const PORT = 3101;

/**
 * Checks a build made the way real deployments are, without the kit. It builds on its own, also in CI,
 * because the main run needs the kit build. One desktop project keeps it short.
 */
export default defineConfig({
  testDir: 'e2e/store',
  outputDir: 'test-results/store',
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure' },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    command: `pnpm build && pnpm start --port ${PORT}`,
    port: PORT,
    reuseExistingServer: false,
    timeout: 240_000,
    // Empty, not unset, so a local env file cannot turn the kit back on.
    // Sample data on purpose: a production server refuses to start without the API otherwise.
    env: { NEXT_PUBLIC_SHOW_KIT: '', DASHBOARD_SAMPLE_DATA: '1' },
  },
});
