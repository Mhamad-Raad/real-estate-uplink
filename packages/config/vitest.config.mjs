import { defineConfig } from 'vitest/config';

// Each boundary test lints real files with the full config; the first one in a cold CI runner
// loads the TypeScript program and can take longer than the 5 s default.
export default defineConfig({
  test: { testTimeout: 30_000 },
});
