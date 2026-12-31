import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { POSTGIS_IMAGE } from '../src/testing.ts';

const dockerfile = readFileSync(
  new URL('../../../infra/docker/postgres/Dockerfile', import.meta.url),
  'utf8',
);

describe('test database image', () => {
  it('is the PostGIS image that the local and server image is built from', () => {
    expect(dockerfile).toContain(`\nFROM ${POSTGIS_IMAGE}\n`);
  });
});

describe.each(['infra/docker/compose.local.yml', 'infra/staging/compose.yml'])('%s', (file) => {
  it('gives the Postgres container an init process', () => {
    const compose = readFileSync(new URL(`../../../${file}`, import.meta.url), 'utf8');
    const postgres = /^ {2}postgres:\n((?: {4}.*\n|\n)+)/m.exec(compose)?.[1];
    // Without it, a failed push to the backup storage restarts the whole database.
    expect(postgres).toMatch(/^ {4}init: true$/m);
  });
});
