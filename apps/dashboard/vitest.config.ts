import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // The api-client keeps its own React for its tests; components here must share the app's one.
  resolve: { tsconfigPaths: true, dedupe: ['react', 'react-dom'] },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./tests/setup.ts'],
    // Bundled, so its React import goes through `dedupe` too.
    server: { deps: { inline: ['@tanstack/react-query'] } },
  },
});
