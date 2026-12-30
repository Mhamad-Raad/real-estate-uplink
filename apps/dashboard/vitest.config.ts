import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // packages/api-client keeps its own dev copy of React (pinned to the mobile app's), and its React
  // Query is installed against that copy. Tests must use the dashboard's React for both (Next does
  // this itself), or every hook from a shared package sees no React.
  resolve: { tsconfigPaths: true, dedupe: ['react', 'react-dom'] },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'e2e/perf/**/*.test.ts'],
    setupFiles: ['./tests/setup.ts'],
    // The first test of a file also loads the screen it tests, which takes long on a busy CI machine.
    testTimeout: 20_000,
    // React Query is bundled, so its React import goes through `dedupe` too.
    server: { deps: { inline: ['@tanstack/react-query'] } },
  },
});
