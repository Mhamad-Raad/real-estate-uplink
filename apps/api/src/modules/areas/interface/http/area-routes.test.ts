import { areaSchema } from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import { CITY_ID, NEIGHBOURHOOD_ID } from '../../../../../tests/support/area-fixtures.ts';
import { inMemoryApp, TEST_LIMITS } from '../../../../../tests/support/in-memory-app.ts';
import { publicReadRules } from '../../../../config/public-read-rules.ts';

const PATH = `/v1/public/areas?cityId=${CITY_ID}`;

describe('GET /v1/public/areas', () => {
  it('answers the public fields of a city on offer and its neighbourhoods', async () => {
    const res = await inMemoryApp().app.request(PATH);
    expect(res.status).toBe(200);
    const areas = areaSchema.array().parse(await res.json());
    expect(areas.map(({ id }) => id).sort()).toEqual([CITY_ID, NEIGHBOURHOOD_ID].sort());
  });

  it('can be cached, and answers 304 to the same ETag', async () => {
    const { app } = inMemoryApp();
    const first = await app.request(PATH);
    const tag = first.headers.get('ETag');
    expect(tag).toMatch(/^"[0-9a-f]+"$/);
    expect(first.headers.get('Cache-Control')).toBe('public, max-age=60');
    const again = await app.request(PATH, { headers: { 'If-None-Match': tag ?? '' } });
    expect(again.status).toBe(304);
    expect(again.headers.get('Cache-Control')).toBe('public, max-age=60');
    expect(await again.text()).toBe('');
  });

  it('counts requests under its own limit, apart from the app config', async () => {
    const { app, hits } = inMemoryApp(1);
    expect((await app.request(PATH)).status).toBe(200);
    const limited = await app.request(PATH);
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Cache-Control')).toBeNull();
    const { areas, appConfig } = publicReadRules(TEST_LIMITS);
    expect(areas.name).not.toBe(appConfig.name);
    expect(hits).toEqual([
      { rule: areas, subject: '203.0.113.7' },
      { rule: areas, subject: '203.0.113.7' },
    ]);
  });

  it('ignores parameters it does not know, and refuses a bad city id', async () => {
    const { app } = inMemoryApp();
    expect((await app.request(`${PATH}&locale=ckb`)).status).toBe(200);
    expect((await app.request('/v1/public/areas?cityId=slemani')).status).toBe(400);
  });

  it('answers not found for a city that is not on offer, uncached', async () => {
    const { app, memory } = inMemoryApp();
    const stored = memory.settings.stored;
    if (stored === null) throw new Error('The fixture has settings.');
    memory.settings.stored = { ...stored, values: { ...stored.values, cityIds: [] } };
    const res = await app.request(PATH);
    expect(res.status).toBe(404);
    expect(res.headers.get('Cache-Control')).toBeNull();
  });
});
