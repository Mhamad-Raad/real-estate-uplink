import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { POSTGIS_IMAGE } from '../src/testing.ts';

const compose = readFileSync(
  new URL('../../../infra/docker/compose.local.yml', import.meta.url),
  'utf8',
);

describe('test database image', () => {
  it('is the same PostGIS image as local development', () => {
    expect(compose).toContain(`image: ${POSTGIS_IMAGE}\n`);
  });
});
