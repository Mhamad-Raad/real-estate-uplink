import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    globalSetup: ['tests/database.setup.ts'],
    hookTimeout: 180_000,
    testTimeout: 30_000,
  },
});
