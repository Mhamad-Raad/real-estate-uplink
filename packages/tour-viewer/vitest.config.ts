import { defineConfig } from 'vitest/config';

// Separate from vite.config.ts, whose root is the WebView page.
// The import test makes real panoramas, which takes over 5 seconds on a busy CI machine.
export default defineConfig({
  test: { include: ['tests/**/*.test.ts'], testTimeout: 30_000 },
});
