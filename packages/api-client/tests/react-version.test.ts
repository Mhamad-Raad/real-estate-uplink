import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

const manifest = z.object({
  dependencies: z.record(z.string(), z.string()).optional(),
  devDependencies: z.record(z.string(), z.string()).optional(),
});

const read = (path: string) =>
  manifest.parse(JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')));

describe('React version', () => {
  /*
   * The mobile bundler resolves the query library from this package's own folder, so it must sit
   * on the same React as the app; two copies of React break every hook. Next.js brings its own
   * React for the dashboard, so only the mobile app has to match.
   */
  it('matches the mobile app exactly', () => {
    const own = read('../package.json').devDependencies?.react;
    const mobile = read('../../../apps/mobile/package.json').dependencies?.react;
    expect(own).toBeDefined();
    expect(own).toBe(mobile);
  });
});
