import {
  type ListingWrite,
  priceHistoryPageSchema,
  staffListingSchema,
  type StaffListing,
} from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import type { StaffApi } from '../port.ts';
import { expectFailure } from './expect-error.ts';

export type ListingsApi = Pick<
  StaffApi,
  | 'listListings'
  | 'getListing'
  | 'createListing'
  | 'saveListing'
  | 'setListingPrices'
  | 'listListingPrices'
  | 'featureListing'
  | 'unfeatureListing'
>;

export type ListingsContractWorld = {
  /** Signed in as an owner, who may do every house write and sees private fields. */
  readonly staff: ListingsApi;
  /** A valid new house in an active neighbourhood, as the dashboard form sends it. */
  readonly write: () => ListingWrite;
  /** A fresh key for each send, as `createIdempotencyKey` makes. */
  readonly newKey: () => string;
};

/** Each test adds its own houses, so the setups may share one database. */
export type ListingsContractSetup = () => Promise<ListingsContractWorld>;

const DAY_MS = 86_400_000;

const titled = (write: ListingWrite, en: string): ListingWrite => ({
  ...write,
  title: { ...write.title, en },
});

const added = async (
  { staff, newKey }: ListingsContractWorld,
  write: ListingWrite,
): Promise<StaffListing> =>
  staffListingSchema.parse(await staff.createListing(write, { idempotencyKey: newKey() }));

const addsOncePerKey = async (setup: ListingsContractSetup) => {
  const { staff, write, newKey } = await setup();
  const house = write();
  const idempotencyKey = newKey();
  const first = staffListingSchema.parse(await staff.createListing(house, { idempotencyKey }));
  expect(first).toMatchObject({ status: 'draft', version: 1, featured: null, photos: [] });
  expect((await staff.createListing(house, { idempotencyKey })).id).toBe(first.id);
  expect(staffListingSchema.parse(await staff.getListing(first.id))).toEqual(first);
};

const answersARetryWithTheHouseNow = async (setup: ListingsContractSetup) => {
  const { staff, write, newKey } = await setup();
  const house = write();
  const idempotencyKey = newKey();
  const first = await staff.createListing(house, { idempotencyKey });
  const listing = titled(house, 'Renamed since');
  await staff.saveListing(first.id, { version: 1, listing });
  const again = await staff.createListing(house, { idempotencyKey });
  expect(again).toMatchObject({ id: first.id, version: 2, title: listing.title });
};

const savesWithTheVersionRead = async (setup: ListingsContractSetup) => {
  const world = await setup();
  const { staff } = world;
  const write = world.write();
  const { id } = await added(world, write);
  expect((await staff.saveListing(id, { version: 1, listing: write })).version).toBe(1);
  const saved = await staff.saveListing(id, { version: 1, listing: titled(write, 'Saved once') });
  expect(saved).toMatchObject({ version: 2, title: { en: 'Saved once' } });
  const late = staff.saveListing(id, { version: 1, listing: titled(write, 'Too late') });
  await expectFailure(late, 'VERSION_CONFLICT');
};

const keepsThePriceHistory = async (setup: ListingsContractSetup) => {
  const world = await setup();
  const { staff } = world;
  const { id, price: before } = await added(world, world.write());
  const price = { ...before, ours: before.ours - 100 };
  const saved = await staff.setListingPrices(id, { version: 1, price });
  expect(saved).toMatchObject({ version: 2, price: { ours: price.ours } });
  expect((await staff.setListingPrices(id, { version: 2, price })).version).toBe(2);
  const history = priceHistoryPageSchema.parse(await staff.listListingPrices(id, { limit: 50 }));
  expect(history.items[0]).toMatchObject({
    field: 'ours',
    oldValue: before.ours,
    newValue: price.ours,
    currency: before.currency,
  });
  expect(history.items.at(-1)?.oldValue).toBeNull();
};

const featuresOnlyHousesOnTheMarket = async (setup: ListingsContractSetup) => {
  const world = await setup();
  const { staff } = world;
  const { id } = await added(world, world.write());
  const featured = { until: new Date(Date.now() + DAY_MS).toISOString(), rank: 1 };
  const refused = staff.featureListing(id, { version: 1, featured });
  const error = await expectFailure(refused, 'VALIDATION_FAILED');
  expect(error.details).toMatchObject({ rule: 'featured_not_on_market' });
  expect((await staff.unfeatureListing(id, { version: 1 })).version).toBe(1);
};

const findsAndPages = async (setup: ListingsContractSetup) => {
  const world = await setup();
  const { staff } = world;
  const key = world.newKey().replace(/[^a-z0-9]/gi, '');
  const word = `contract${key.toLowerCase()}`;
  const one = await added(world, titled(world.write(), `${word} one`));
  const two = await added(world, titled(world.write(), `${word} two`));
  const byCode = await staff.listListings({ code: one.code }, { limit: 10 });
  expect(byCode.items.map(({ id }) => id)).toEqual([one.id]);
  const query = { q: word, sort: { by: 'code', order: 'desc' } } as const;
  const first = await staff.listListings(query, { limit: 1 });
  expect(first.items.map(({ id }) => id)).toEqual([two.id]);
  expect(first.nextCursor).not.toBeNull();
  const next = await staff.listListings(query, { limit: 1, cursor: first.nextCursor ?? '' });
  expect(next.items.map(({ id }) => id)).toEqual([one.id]);
  expect(next.nextCursor).toBeNull();
};

/** What every adapter of the staff house calls must do, the same way the API does. */
export const describeStaffListingsContract = (adapter: string, setup: ListingsContractSetup) => {
  describe(`${adapter}: staff listings contract`, () => {
    it('adds a draft once per key, with its code, and reads it back', () => addsOncePerKey(setup));
    it('answers a retried key with the house as it is now', () =>
      answersARetryWithTheHouseNow(setup));
    it('saves nothing for a save that changes nothing, and refuses an old version', () =>
      savesWithTheVersionRead(setup));
    it('keeps every price change in the history, newest first', () => keepsThePriceHistory(setup));
    it('gives a Featured place only to a house on the market', () =>
      featuresOnlyHousesOnTheMarket(setup));
    it('finds a house by its code or a title word, and pages with a cursor', () =>
      findsAndPages(setup));
  });
};
