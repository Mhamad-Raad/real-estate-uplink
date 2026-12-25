import { defineConfig, devices } from '@playwright/test';

// Another checkout may already serve 3100, and a local run would reuse it: give each one its own port.
const PORT = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: 'e2e',
  // The build without the kit and the speed check have their own configs (playwright.*.config.ts).
  testIgnore: ['store/**', 'perf/**', 'api/**'],
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure' },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    { name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    // CI builds in a step of its own, so a failed build shows as such and not as a server timeout.
    command: process.env.CI
      ? `pnpm start --port ${PORT}`
      : `pnpm build && pnpm start --port ${PORT}`,
    port: PORT,
    // Always a fresh production server: a dev server left running may show private sample houses.
    reuseExistingServer: false,
    timeout: 240_000,
    // Sample data on purpose: a production server refuses to start without the API otherwise.
    env: { NEXT_PUBLIC_SHOW_KIT: '1', DASHBOARD_SAMPLE_DATA: '1' },
  },
});
