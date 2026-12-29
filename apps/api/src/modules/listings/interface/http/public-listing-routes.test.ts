import { listingCardSchema, listingDetailSchema, pageSchema } from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import { inMemoryApp } from '../../../../../tests/support/in-memory-app.ts';
import { publicHouse } from '../../../../../tests/support/public-house-fixtures.ts';

const cityId = '00000000-0000-7000-8000-0000000000a2';
const LISTINGS = '/v1/public/listings';
const setup = (limit?: number) => {
  const { app, hits, memory } = inMemoryApp(limit);
  memory.publicHouses.houses.push(publicHouse(1), publicHouse(2), publicHouse(3));
  return { get: (path: string, headers = {}) => app.request(path, { headers }), hits, memory };
};
const codeOf = async (res: Response) =>
  ((await res.json()) as { error: { code: string } }).error.code;

const READS = [
  `${LISTINGS}?cityId=${cityId}`,
  `/v1/public/map-pins?cityId=${cityId}`,
  `${LISTINGS}/UPL-0001`,
  `${LISTINGS}/UPL-0001/similar`,
];

describe('public listing routes', () => {
  it.each(READS)('answers %s without sign-in, for caches to keep a minute', async (path) => {
    const { get } = setup();
    const res = await get(path);
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toMatch(/public.*max-age=60/);
    const again = await get(path, { 'If-None-Match': res.headers.get('ETag') ?? '' });
    expect(again.status).toBe(304);
  });

  it('limits each read on its own, by address', async () => {
    const { get, hits } = setup();
    for (const path of READS) await get(path);
    expect(hits.map(({ rule }) => rule.name)).toEqual([
      'public-listings',
      'public-map-pins',
      'public-listing',
      'public-similar',
    ]);
    expect(new Set(hits.map(({ subject }) => subject)).size).toBe(1);
    const refused = await setup(0).get(`${LISTINGS}/UPL-0001`);
    expect(refused.status).toBe(429);
    expect(refused.headers.get('Cache-Control') ?? '').not.toMatch(/public/);
  });

  it('pages with the cursor of the answer before', async () => {
    const { get } = setup();
    const page = pageSchema(listingCardSchema);
    const path = `${LISTINGS}?cityId=${cityId}&limit=2`;
    const first = page.parse(await (await get(path)).json());
    expect(first.items.map(({ code }) => code)).toEqual(['UPL-0001', 'UPL-0002']);
    const rest = await get(`${path}&cursor=${first.nextCursor ?? ''}`);
    const second = page.parse(await rest.json());
    expect(second.items.map(({ code }) => code)).toEqual(['UPL-0003']);
    expect(second.nextCursor).toBeNull();
    const foreign = await get(`${path}&deal=rent&cursor=${first.nextCursor ?? ''}`);
    expect([foreign.status, await codeOf(foreign)]).toEqual([422, 'VALIDATION_FAILED']);
  });

  it.each([
    '',
    '?cityId=slemani',
    `?cityId=${cityId}&bbox=0x2d,35,46,36`,
    `?cityId=${cityId}&limit=0x10`,
    `?cityId=${cityId}&deal=rent&payment=cash`,
    `?cityId=${cityId}&bbox=1,2,3`,
    `?cityId=${cityId}&priceMin=9&priceMax=1`,
    `?cityId=${cityId}&sort=distance`,
    `?cityId=${cityId}&limit=0`,
  ])('refuses the search %s', async (query) => {
    const { get, memory } = setup();
    const res = await get(`${LISTINGS}${query}`);
    expect([res.status, await codeOf(res)]).toEqual([400, 'VALIDATION_FAILED']);
    expect(memory.publicHouses.asked).toEqual([]);
  });

  it('answers a code nobody can see and one that is no code', async () => {
    const { get } = setup();
    const unknown = await get(`${LISTINGS}/UPL-0009`);
    expect([unknown.status, await codeOf(unknown)]).toEqual([404, 'NOT_FOUND']);
    expect(unknown.headers.get('Cache-Control') ?? '').not.toMatch(/public/);
    expect((await get(`${LISTINGS}/house-one`)).status).toBe(400);
  });

  it('sends the address of an uploaded photo, never its storage key', async () => {
    const { get, memory } = setup();
    const [photo] = publicHouse(4).photos;
    const uploaded = { ...photo, variants: [{ width: 600, key: 'listings/a.jpg' }] };
    memory.publicHouses.houses.push(publicHouse(4, { photos: [uploaded] }));
    const { coverPhoto } = listingDetailSchema.parse(
      await (await get(`${LISTINGS}/UPL-0004`)).json(),
    );
    expect(coverPhoto.variants).toEqual([
      { width: 600, url: 'https://media.example.com/listings/a.jpg' },
    ]);
  });

  it('shows an address only when the house has one to show', async () => {
    const { get, memory } = setup();
    const point = { lat: 35.6, lng: 45.4 };
    memory.publicHouses.houses.push(
      publicHouse(5, {
        address: { ckb: 'شەقامی سالم' },
        place: { precision: 'exact', publicPoint: point },
      }),
    );
    const shown = listingDetailSchema.parse(await (await get(`${LISTINGS}/UPL-0005`)).json());
    expect(shown.address).toEqual({ ckb: 'شەقامی سالم' });
    expect(shown.location).toEqual({ precision: 'exact', point });
    const hidden = listingDetailSchema.parse(await (await get(`${LISTINGS}/UPL-0001`)).json());
    expect(hidden).not.toHaveProperty('address');
    expect(hidden.location).toMatchObject({ precision: 'approximate' });
  });
});
