import { pageSchema, priceHistoryPageSchema, staffListingSchema } from '@uplink/contracts';
import { listings } from '@uplink/db';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import {
  encodeCursor,
  houseListOf,
} from '../../src/modules/listings/interface/http/listing-cursor.ts';
import { houseIn, listingDatabase, uniqueWord } from '../support/listing-database.ts';
import { errorOf, PHOTOGRAPHER } from '../support/route-database.ts';

const database = await listingDatabase('listing_route_edges');
const { db, send, addPhoto } = database;
afterAll(database.close);

const LIST = '/v1/staff/listings';

const create = async (title: string) => {
  const key = `key-${uniqueWord()}`;
  const res = await send(
    'POST',
    LIST,
    'agent',
    { listing: houseIn(title) },
    {
      'Idempotency-Key': key,
    },
  );
  expect(res.status).toBe(201);
  return staffListingSchema.parse(await res.json());
};

const list = (params: Record<string, string>, role = 'owner') =>
  send('GET', `${LIST}?${new URLSearchParams(params).toString()}`, role);

describe('staff listing cursors', () => {
  it('refuses a cursor from another order or other filters', async () => {
    const word = uniqueWord();
    await create(word);
    await create(word);
    const first = pageSchema(staffListingSchema).parse(
      await (await list({ q: word, sort: 'price_asc', limit: '1' })).json(),
    );
    const cursor = first.nextCursor ?? '';
    for (const params of [
      { q: word, sort: 'code_asc', cursor },
      { q: `${word} more`, sort: 'price_asc', cursor },
      { q: word, sort: 'price_asc', status: 'draft', cursor },
    ]) {
      const res = await list(params);
      expect(res.status).toBe(422);
      expect((await errorOf(res)).details).toEqual({ rule: 'cursor' });
    }
  });

  it('refuses a malformed cursor', async () => {
    const bad = await list({ cursor: Buffer.from('{"list":').toString('base64url') });
    expect(bad.status).toBe(422);
    expect((await list({ cursor: 'not a cursor!' })).status).toBe(400);
  });

  it('answers an empty page for a position past every house, also past int range', async () => {
    const word = uniqueWord();
    const house = await create(word);
    const query = { q: word, sort: { by: 'code', order: 'asc' } } as const;
    const cursor = encodeCursor(houseListOf(query), { key: 2 ** 40, id: house.id });
    const res = await list({ q: word, sort: 'code_asc', cursor });
    expect(res.status).toBe(200);
    expect(pageSchema(staffListingSchema).parse(await res.json()).items).toEqual([]);
  });
});

describe('If-Match on staff house writes', () => {
  it('refuses a version other than the body one, and takes * as any', async () => {
    const house = await create(uniqueWord());
    const path = `${LIST}/${house.id}`;
    const body = { version: 1, listing: houseIn(uniqueWord()) };
    for (const ifMatch of ['"2"', 'W/"3"', 'garbage']) {
      const res = await send('PUT', path, 'agent', body, { 'If-Match': ifMatch });
      expect(res.status).toBe(422);
      expect((await errorOf(res)).details).toEqual({ rule: 'if_match' });
    }
    const saved = await send('PUT', path, 'agent', body, { 'If-Match': '*' });
    expect(saved.status).toBe(200);
    expect(saved.headers.get('ETag')).toBe('"2"');
  });
});

describe('a photographer', () => {
  it('lists and reads assigned houses and their prices, and nothing else', async () => {
    const word = uniqueWord();
    const [mine, other] = [await create(word), await create(word)];
    await db
      .update(listings)
      .set({ photographerId: PHOTOGRAPHER.id })
      .where(eq(listings.id, mine.id));
    const page = pageSchema(staffListingSchema).parse(
      await (await list({ q: word }, 'photographer')).json(),
    );
    expect(page.items.map(({ id }) => id)).toEqual([mine.id]);
    expect((await send('GET', `${LIST}/${mine.id}`, 'photographer')).status).toBe(200);
    const prices = await send('GET', `${LIST}/${mine.id}/prices`, 'photographer');
    expect(priceHistoryPageSchema.parse(await prices.json()).items.length).toBeGreaterThan(0);
    expect((await send('GET', `${LIST}/${other.id}`, 'photographer')).status).toBe(403);
    expect((await send('GET', `${LIST}/${other.id}/prices`, 'photographer')).status).toBe(403);
  });
});

describe('photos without a media origin', () => {
  it('leaves out an uploaded photo instead of failing the answer', async () => {
    const house = await create(uniqueWord());
    const sample = await addPhoto(house.id);
    await addPhoto(house.id, 'ready', 'listings/variants');
    const res = await send('GET', `${LIST}/${house.id}`, 'owner');
    expect(res.status).toBe(200);
    const shown = staffListingSchema.parse(await res.json());
    expect(shown.photos.map(({ id }) => id)).toEqual([sample]);
    const page = await list({ code: house.code });
    expect(page.status).toBe(200);
    expect(pageSchema(staffListingSchema).parse(await page.json()).items[0]?.photos).toHaveLength(
      1,
    );
  });
});
