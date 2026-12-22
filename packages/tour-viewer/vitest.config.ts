import { defineConfig } from 'vitest/config';

// Separate from vite.config.ts, whose root is the WebView page.
export default defineConfig({ test: { include: ['tests/**/*.test.ts'] } });
