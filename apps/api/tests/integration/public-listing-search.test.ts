import {
  listingCardSchema,
  listingDetailSchema,
  type ListingWrite,
  mapPinSchema,
  pageSchema,
} from '@uplink/contracts';
import { listings, listingScores } from '@uplink/db';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { CITY_ID } from '../support/area-fixtures.ts';
import { as, houseIn, listingDatabase, uniqueWord } from '../support/listing-database.ts';
import { ADMIN } from '../support/route-database.ts';

const { db, close, useCases, addPhoto, addNeighbourhood, send } =
  await listingDatabase('public_listing_search');
afterAll(close);

const publicHouse = async (title: string, overrides: Partial<ListingWrite> = {}) => {
  const house = await useCases.createListing(as(ADMIN), houseIn(title, overrides));
  await addPhoto(house.id);
  await db
    .update(listings)
    .set({ status: 'published', publishedAt: new Date('2026-12-01T09:00:00Z') })
    .where(eq(listings.id, house.id));
  return house;
};

const get = (params: Record<string, string>, path = 'listings') =>
  send(
    'GET',
    `/v1/public/${path}?${new URLSearchParams({ cityId: CITY_ID, ...params }).toString()}`,
  );
const pageOf = async (params: Record<string, string>) => {
  const res = await get(params);
  expect(res.status).toBe(200);
  return pageSchema(listingCardSchema).parse(await res.json());
};
const codesFor = async (params: Record<string, string>) =>
  (await pageOf(params)).items.map(({ code }) => code);

describe('text search', () => {
  it.each([
    ['Arabic letters for a Kurdish title', 'خانووی کاکەیی', 'كاكهيي'],
    ['Kurdish letters for an Arabic title', 'بيت كبير للبيع', 'کبیر'],
    ['words in any order', 'باخی گەورە', 'گەورە باخی'],
    ['part of a word', 'Panoramic', 'noram'],
    ['any case', 'Hillside', 'HILLSIDE'],
  ])('finds %s', async (_, title, q) => {
    const { code } = await publicHouse(title);
    expect(await codesFor({ q })).toContain(code);
  });

  it('finds a house by the name of its area, in either spelling', async () => {
    const areaId = await addNeighbourhood('گردی یاری');
    const { code } = await publicHouse(uniqueWord(), { areaId });
    expect(await codesFor({ q: 'گردي ياري' })).toEqual([code]);
    expect(await codesFor({ q: 'گردی', areaIds: areaId })).toEqual([code]);
  });

  it('takes wildcards and quotes as plain letters', async () => {
    const word = uniqueWord();
    await publicHouse(word);
    for (const q of ['%', '_', "'; drop table listings; --", '\\']) {
      expect((await get({ q: `${word}zz ${q}` })).status).toBe(200);
      expect(await codesFor({ q: `${word}zz ${q}` })).toEqual([]);
    }
  });
});

describe('paging', () => {
  it.each(['newest', 'price_asc', 'price_desc', 'hot'])(
    'shows houses with equal times, prices and scores once each in %s',
    async (sort) => {
      const word = uniqueWord();
      const houses = [];
      for (let n = 0; n < 7; n += 1) houses.push(await publicHouse(`${word} ${n}`));
      const ids = houses.map(({ id }) => id);
      await db
        .insert(listingScores)
        .values(ids.slice(0, 4).map((listingId) => ({ listingId, hotScore: 0.1 + 0.2 })));
      const found: string[] = [];
      let cursor: string | null = null;
      do {
        const page = await pageOf({ q: word, sort, limit: '2', ...(cursor && { cursor }) });
        found.push(...page.items.map(({ code }) => code));
        cursor = page.nextCursor;
      } while (cursor !== null);
      expect(found).toHaveLength(7);
      expect(new Set(found).size).toBe(7);
      await db.delete(listingScores).where(inArray(listingScores.listingId, ids));
    },
  );
});

describe('paging while houses come and go', () => {
  const setAt = (id: string, hour: number) =>
    db
      .update(listings)
      .set({ status: 'published', publishedAt: new Date(Date.UTC(2026, 11, 1, hour)) })
      .where(eq(listings.id, id));
  const archive = (id: string) =>
    db.update(listings).set({ status: 'archived' }).where(eq(listings.id, id));

  it.each(['newest', 'price_asc'])(
    'shows every house that stays once in %s, even when the last one shown is archived',
    async (sort) => {
      const word = uniqueWord();
      const houses: { id: string; code: string }[] = [];
      for (let n = 0; n < 6; n += 1) {
        const house = await publicHouse(`${word} ${n}`);
        await setAt(house.id, 12 - n);
        houses.push(house);
      }
      const codes = houses.map(({ code }) => code);
      const first = await pageOf({ q: word, sort, limit: '2' });
      expect(first.items.map(({ code }) => code)).toEqual(codes.slice(0, 2));

      await archive(houses[1]?.id ?? '');
      await archive(houses[3]?.id ?? '');
      const newcomer = await publicHouse(`${word} new`);
      await setAt(newcomer.id, 20);

      const rest = await pageOf({ q: word, sort, cursor: first.nextCursor ?? '' });
      expect(rest.items.map(({ code }) => code)).toEqual([codes[2], codes[4], codes[5]]);
      expect(rest.nextCursor).toBeNull();
      const again = await pageOf({ q: word, sort });
      expect(again.items[0]?.code).toBe(newcomer.code);
    },
  );
});

describe('similar rentals', () => {
  it('are compared within one rent period, however near the other prices are', async () => {
    const areaId = await addNeighbourhood(uniqueWord());
    const rental = (period: 'monthly' | 'yearly', ours: number) =>
      publicHouse(uniqueWord(), {
        areaId,
        price: { currency: 'USD', official: ours, ours, terms: { kind: 'rent', period } },
      });
    const monthly = [await rental('monthly', 50_000), await rental('monthly', 90_000)];
    const yearly = [await rental('yearly', 50_000), await rental('yearly', 600_000)];
    for (const [house, twin] of [monthly, yearly, monthly.toReversed(), yearly.toReversed()]) {
      const res = await send('GET', `/v1/public/listings/${house?.code ?? ''}/similar`);
      const similar = listingCardSchema.array().parse(await res.json());
      expect(similar.map(({ code }) => code)).toEqual([twin?.code]);
    }
  });
});

describe('an uploaded photo', () => {
  it('has its address on the media host in the list, the page and similar houses', async () => {
    const areaId = await addNeighbourhood(uniqueWord());
    const [first, second] = [uniqueWord(), uniqueWord()];
    const price = {
      currency: 'USD',
      official: 77_000_000,
      ours: 77_000_000,
      terms: {
        kind: 'installments',
        downPayment: 17_000_000,
        monthlyPayment: 5_000_000,
        months: 12,
      },
    } as const;
    const houses = [];
    for (const word of [first, second]) {
      const house = await useCases.createListing(as(ADMIN), houseIn(word, { areaId, price }));
      await addPhoto(house.id, 'ready', 'media');
      await db
        .update(listings)
        .set({ status: 'published', publishedAt: new Date() })
        .where(eq(listings.id, house.id));
      houses.push(house);
    }
    const code = houses[0]?.code ?? '';
    const [card] = (await pageOf({ q: first })).items;
    const detail = listingDetailSchema.parse(
      await (await send('GET', `/v1/public/listings/${code}`)).json(),
    );
    const similar = await send('GET', `/v1/public/listings/${code}/similar`);
    const [other] = listingCardSchema.array().parse(await similar.json());
    expect(other?.code).toBe(houses[1]?.code);
    for (const photo of [card?.coverPhoto, detail.coverPhoto, other?.coverPhoto]) {
      expect(photo?.variants[0]?.url).toMatch(/^https:\/\/media\.example\.com\/media\//);
    }
    const pins = mapPinSchema.array().parse(await (await get({ q: first }, 'map-pins')).json());
    expect(pins.map((pin) => pin.code)).toEqual([code]);
  });
});

describe('installment limits', () => {
  it('compare dinars at the rate of today, the limit itself included', async () => {
    const word = uniqueWord();
    const price = (monthlyPayment: number) =>
      ({
        currency: 'IQD',
        official: 65_000_000,
        ours: 60_000_000,
        terms: { kind: 'installments', downPayment: 30_000_000, monthlyPayment, months: 24 },
      }) as const;
    const cheap = await publicHouse(`${word} a`, { price: price(1_500_000) });
    await publicHouse(`${word} b`, { price: price(1_500_015) });
    const sale = { q: word, deal: 'sale', payment: 'installments' };
    expect(await codesFor({ ...sale, monthlyMax: '100000' })).toEqual([cheap.code]);
    expect(await codesFor({ ...sale, monthlyMax: '99999' })).toEqual([]);
    expect(await codesFor({ ...sale, downPaymentMax: '2000000' })).toHaveLength(2);
    expect(await codesFor({ ...sale, downPaymentMax: '1999999' })).toEqual([]);
  });
});

describe('extreme values', () => {
  it.each<Record<string, string>>([
    { priceMin: '99999999999999' },
    { sizeMin: '99999999999999' },
    { sizeMax: '99999999999999' },
    { bedroomsMin: '99999999999999' },
    { bathroomsMin: '99999999999999' },
    { deal: 'sale', payment: 'installments', monthlyMax: '99999999999999' },
    { bbox: '-180,-90,180,90' },
    { bbox: '45,35,45.0000000000001,35.0000000000001' },
    { bbox: '1e-300,35,46,36' },
    { q: '\u0000' },
    { q: 'a'.repeat(100) },
    { q: '\ud800' },
    { q: 'a b c d e f g h i j k l m n o p q r s t u v w x y z' },
  ])('never break a search: %o', async (params) => {
    expect((await get(params)).status).toBeLessThan(500);
    expect((await get(params, 'map-pins')).status).toBeLessThan(500);
  });
});
