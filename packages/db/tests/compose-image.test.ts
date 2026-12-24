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
