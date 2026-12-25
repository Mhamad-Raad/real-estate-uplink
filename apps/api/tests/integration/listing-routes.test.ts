import {
  pageSchema,
  priceHistoryPageSchema,
  staffListingSchema,
  type StaffListing,
} from '@uplink/contracts';
import { idempotencyKeys, listings } from '@uplink/db';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { CITY_ID } from '../support/area-fixtures.ts';
import { as, houseIn, listingDatabase, uniqueWord } from '../support/listing-database.ts';
import { AGENT, PHOTOGRAPHER } from '../support/route-database.ts';

const database = await listingDatabase('listing_routes');
const { db, send, useCases, addNeighbourhood } = database;
afterAll(database.close);

const LIST = '/v1/staff/listings';
const housePage = pageSchema(staffListingSchema);

const create = async (title: string, key = `key-${uniqueWord()}`) => {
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

const search = async (role: string, params: Record<string, string>) => {
  const res = await send('GET', `${LIST}?${new URLSearchParams(params).toString()}`, role);
  expect(res.status).toBe(200);
  return housePage.parse(await res.json());
};

const idsOf = (page: { items: readonly StaffListing[] }) => page.items.map(({ id }) => id);

describe('staff listing routes on Postgres', () => {
  it('adds one house for a key sent twice', async () => {
    const word = uniqueWord();
    const key = `key-${word}`;
    const first = await create(word, key);
    const again = await create(word, key);
    expect(again.id).toBe(first.id);
    expect(idsOf(await search('owner', { q: word }))).toEqual([first.id]);
  });

  it('keeps only the id of a new house, and replays it as the sender sees it now', async () => {
    const key = `key-${uniqueWord()}`;
    const body = { listing: houseIn(uniqueWord()) };
    const headers = { 'Idempotency-Key': key, 'X-Test-Staff-Id': AGENT.id };
    const first = await send('POST', LIST, 'agent', body, headers);
    const created = staffListingSchema.parse(await first.json());
    expect(created.owner).toBeDefined();
    const [kept] = await db
      .select({ body: idempotencyKeys.responseBody, status: idempotencyKeys.responseStatus })
      .from(idempotencyKeys)
      .where(eq(idempotencyKeys.key, key));
    expect(kept).toEqual({ status: 201, body: { listingId: created.id } });
    const again = await send('POST', LIST, 'agent', body, headers);
    expect(again.status).toBe(201);
    expect(staffListingSchema.parse(await again.json()).owner).toEqual(created.owner);
    // The same member, since moved to Viewer, retries: the replay no longer holds the owner.
    const demoted = await send('POST', LIST, 'viewer', body, headers);
    expect(demoted.status).toBe(201);
    expect(demoted.headers.get('Idempotent-Replayed')).toBe('true');
    expect(demoted.headers.get('ETag')).toBe('"1"');
    const text = await demoted.text();
    expect(text).toContain(created.id);
    expect(text).not.toContain(created.owner?.phone ?? 'missing');
    expect(staffListingSchema.parse(JSON.parse(text)).owner).toBeUndefined();
  });

  it('finds houses by word, area name, city and code, and pages by price', async () => {
    const word = uniqueWord();
    const [cheap, middle, dear] = [await create(word), await create(word), await create(word)];
    const price = (house: StaffListing, ours: number) =>
      useCases.setListingPrices(as(AGENT), {
        id: house.id,
        version: house.version,
        price: { ...house.price, ours },
      });
    await price(cheap, 10_000_000);
    await price(middle, 11_000_000);
    await price(dear, 12_000_000);
    const first = await search('owner', { q: word, sort: 'price_asc', limit: '2' });
    expect(idsOf(first)).toEqual([cheap.id, middle.id]);
    const rest = await search('owner', {
      q: word,
      sort: 'price_asc',
      limit: '2',
      cursor: first.nextCursor ?? '',
    });
    expect(idsOf(rest)).toEqual([dear.id]);
    expect(rest.nextCursor).toBeNull();
    expect(idsOf(await search('owner', { q: word, sort: 'code_desc' }))).toEqual([
      dear.id,
      middle.id,
      cheap.id,
    ]);
    expect(idsOf(await search('owner', { code: middle.code }))).toEqual([middle.id]);
    expect(idsOf(await search('owner', { q: word, cityId: CITY_ID }))).toHaveLength(3);
  });

  it('finds a house by the name of its neighbourhood', async () => {
    const place = uniqueWord();
    const areaId = await addNeighbourhood(place);
    const res = await send(
      'POST',
      LIST,
      'agent',
      { listing: houseIn(uniqueWord(), { areaId }) },
      {
        'Idempotency-Key': `key-${uniqueWord()}`,
      },
    );
    const house = staffListingSchema.parse(await res.json());
    expect(idsOf(await search('viewer', { q: place }))).toEqual([house.id]);
  });

  it('never sends the owner or the notes to a viewer or a photographer', async () => {
    const word = uniqueWord();
    const house = await create(word);
    await db
      .update(listings)
      .set({ photographerId: PHOTOGRAPHER.id })
      .where(eq(listings.id, house.id));
    for (const role of ['viewer', 'photographer']) {
      for (const path of [`${LIST}?q=${word}`, `${LIST}/${house.id}`]) {
        const res = await send('GET', path, role);
        expect(res.status).toBe(200);
        const body = await res.text();
        expect(body).toContain(house.id);
        expect(body).not.toContain(house.owner?.phone ?? 'missing');
        expect(body).not.toContain('internalNotes');
        expect(body).not.toContain('"owner"');
      }
    }
    expect((await search('agent', { q: word })).items[0]?.owner).toEqual(house.owner);
  });

  it('saves with If-Match, answers a conflict for an old version, and lists price changes', async () => {
    const house = await create(uniqueWord());
    const path = `${LIST}/${house.id}`;
    const body = { version: 1, listing: houseIn(uniqueWord()) };
    const saved = await send('PUT', path, 'agent', body, { 'If-Match': '"1"' });
    expect(saved.status).toBe(200);
    expect(saved.headers.get('ETag')).toBe('"2"');
    const stale = await send('PUT', path, 'agent', body);
    expect(stale.status).toBe(409);
    const price = { ...house.price, ours: house.price.ours - 50_000 };
    expect((await send('PUT', `${path}/prices`, 'agent', { version: 2, price })).status).toBe(200);
    const history = await send('GET', `${path}/prices?limit=1`, 'viewer');
    const page = priceHistoryPageSchema.parse(await history.json());
    expect(page.items.map(({ newValue }) => newValue)).toEqual([price.ours]);
    expect(page.nextCursor).not.toBeNull();
  });

  it('refuses a stranger and roles that may not write', async () => {
    expect((await send('GET', LIST)).status).toBe(401);
    for (const role of ['viewer', 'photographer']) {
      const res = await send(
        'POST',
        LIST,
        role,
        { listing: houseIn(uniqueWord()) },
        {
          'Idempotency-Key': `key-${uniqueWord()}`,
        },
      );
      expect(res.status).toBe(403);
    }
  });
});
