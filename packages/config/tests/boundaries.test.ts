import { describe, expect, it } from 'vitest';
import apiClientConfig from '../../api-client/eslint.config.mjs';
import { apiBoundaries, appBoundaries, base } from '../eslint/index.js';
import { createLinter } from './lint.ts';

const LAYER = 'boundaries/dependencies';
const PACKAGE = 'no-restricted-imports';
const using = (path: string) => `import { value } from '${path}';\nexport const copy = value;\n`;

describe('API layers', () => {
  const lint = createLinter('api', apiBoundaries);
  const inListings = (layer: string, path: string) =>
    lint(`src/modules/listings/${layer}/value.ts`, using(path));

  it.each([
    ['domain', '../../../shared/kernel/value'],
    ['application', '../domain/value'],
    ['application', '../../leads/application/value'],
    ['application', '@uplink/contracts'],
    ['application', '@uplink/pano2vr'],
    ['infrastructure', '../application/value'],
    ['infrastructure', '../../../shared/infrastructure/value'],
    ['infrastructure', 'drizzle-orm'],
    ['interface', '../application/value'],
    ['interface', '../../../shared/http/value'],
    ['interface', 'hono'],
  ])('lets %s import %s', async (layer, path) => {
    expect(await inListings(layer, path)).toEqual([]);
  });

  it.each([
    ['domain', '../application/value', LAYER],
    ['domain', '../infrastructure/value', LAYER],
    ['domain', '../../leads/domain/value', LAYER],
    ['domain', 'zod', PACKAGE],
    ['domain', 'node:crypto', PACKAGE],
    ['application', '../infrastructure/value', LAYER],
    ['application', '../interface/value', LAYER],
    ['application', '../../leads/domain/value', LAYER],
    ['application', '../../../shared/infrastructure/value', LAYER],
    ['application', 'drizzle-orm', PACKAGE],
    ['application', 'hono', PACKAGE],
    ['application', '@uplink/db', PACKAGE],
    ['application', '@uplink/pano2vr/images', PACKAGE],
    ['infrastructure', '../interface/value', LAYER],
    ['interface', '../infrastructure/value', LAYER],
    ['interface', '../../../shared/infrastructure/value', LAYER],
  ])('stops %s from importing %s', async (layer, path, rule) => {
    expect(await inListings(layer, path)).toEqual([rule]);
  });

  it('checks re-exports and dynamic imports too', async () => {
    const reExport = "export { value } from '../infrastructure/value';\n";
    const dynamic = "export const load = () => import('../infrastructure/value');\n";
    const dynamicPackage = "export const load = () => import('drizzle-orm');\n";
    const file = 'src/modules/listings/application/value.ts';
    expect(await lint(file, reExport)).toEqual([LAYER]);
    expect(await lint(file, dynamic)).toContain(LAYER);
    expect(await lint(file, dynamicPackage)).toEqual(['no-restricted-syntax']);
  });

  it('lets the composition root wire everything', async () => {
    const path = './modules/listings/infrastructure/value';
    expect(await lint('src/main.ts', using(path))).toEqual([]);
    expect(await lint('src/worker.ts', using(path))).toEqual([]);
    expect(await lint('src/app.ts', using(path))).toEqual([]);
    expect(await lint('src/main.ts', using('./app'))).toEqual([]);
  });

  it('keeps the kernel independent', async () => {
    const path = '../../modules/listings/domain/value';
    expect(await lint('src/shared/kernel/value.ts', using(path))).toEqual([LAYER]);
  });

  it('rejects files outside the known layers', async () => {
    const code = 'export const value = 1;\n';
    expect(await lint('src/helpers/value.ts', code)).toEqual(['boundaries/no-unknown-files']);
  });
});

describe('database package in the API', () => {
  const lint = createLinter('api', [...base, ...apiBoundaries]);
  const code = "import { value } from '@uplink/db';\nexport const copy = value;\n";

  it.each([
    'src/modules/listings/infrastructure/value.ts',
    'src/shared/infrastructure/value.ts',
    'src/main.ts',
  ])('is allowed in %s', async (file) => {
    expect(await lint(file, code)).not.toContain(PACKAGE);
  });

  it.each([
    'src/modules/listings/domain/value.ts',
    'src/modules/listings/application/value.ts',
    'src/modules/listings/interface/value.ts',
    'src/shared/http/value.ts',
    'src/shared/kernel/value.ts',
    'src/config/value.ts',
  ])('is refused in %s', async (file) => {
    expect(await lint(file, code)).toContain(PACKAGE);
  });

  it('keeps its test helpers out of adapters', async () => {
    const helpers = "import { value } from '@uplink/db/testing';\nexport const copy = value;\n";
    expect(await lint('src/shared/infrastructure/value.ts', helpers)).toContain(PACKAGE);
  });

  it('lets the kernel import zod and the contracts, nothing else', async () => {
    const file = 'src/shared/kernel/value.ts';
    expect(await lint(file, using('zod'))).not.toContain(PACKAGE);
    expect(await lint(file, using('@uplink/contracts'))).not.toContain(PACKAGE);
    expect(await lint(file, using('@uplink/contracts/samples'))).toContain(PACKAGE);
    expect(await lint(file, using('hono'))).toContain(PACKAGE);
    expect(await lint(file, using('node:crypto'))).toContain(PACKAGE);
  });
});

describe('app layers', () => {
  const lint = createLinter('app', appBoundaries({ routes: 'app' }));

  it.each([
    ['app/value.ts', '../src/features/home/value'],
    ['src/features/home/value.ts', '../../ui/value'],
    ['src/features/home/value.ts', '../search'],
    ['src/ui/value.ts', '../lib/value'],
  ])('lets %s import %s', async (file, path) => {
    expect(await lint(file, using(path))).toEqual([]);
  });

  it.each([
    ['src/features/home/value.ts', '../search/value'],
    ['src/features/home/value.ts', '../../mocks/value'],
    ['src/ui/value.ts', '../features/home/value'],
    ['src/lib/value.ts', '../ui/value'],
  ])('stops %s from importing %s', async (file, path) => {
    expect(await lint(file, using(path))).toEqual([LAYER]);
  });

  it.each(['@uplink/api-client/sample', '@uplink/contracts/samples'])(
    'keeps %s inside the mocks',
    async (path) => {
      expect(await lint('src/mocks/value.ts', using(path))).toEqual([]);
      expect(await lint('src/features/home/value.ts', using(path))).toEqual([PACKAGE]);
      expect(await lint('app/value.ts', using(path))).toEqual([PACKAGE]);
    },
  );
});

describe('database package outside the API', () => {
  const app = createLinter('app', [...base, ...appBoundaries({ routes: 'app' })]);
  const apiClient = createLinter('api-client', apiClientConfig);

  it.each(['app/value.ts', 'src/features/home/value.ts', 'src/mocks/value.ts', 'src/ui/value.ts'])(
    'is refused in the app file %s, next to the sample rule',
    async (file) => {
      expect(await app(file, using('@uplink/db'))).toContain(PACKAGE);
      expect(await app(file, using('@uplink/db/testing'))).toContain(PACKAGE);
    },
  );

  it.each(['src/value.ts', 'src/sample/value.ts'])(
    'is refused in the api client file %s',
    async (file) => {
      expect(await apiClient(file, using('@uplink/db'))).toContain(PACKAGE);
    },
  );

  it('still keeps sample data in the sample adapter of the api client', async () => {
    expect(await apiClient('src/value.ts', using('@uplink/contracts/samples'))).toContain(PACKAGE);
    expect(
      await apiClient('src/sample/value.ts', using('@uplink/contracts/samples')),
    ).not.toContain(PACKAGE);
  });
});
