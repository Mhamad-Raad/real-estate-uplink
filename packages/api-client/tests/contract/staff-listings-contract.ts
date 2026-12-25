import {
  type ListingWrite,
  priceHistoryPageSchema,
  staffListingSchema,
  type StaffListing,
} from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import { isUplinkApiError } from '../../src/index.ts';
import type { StaffApi } from '../../src/port.ts';

/**
 * What the staff listings part of any `StaffApi` must do, whatever answers it: the sample
 * adapter now, the HTTP adapter against the real API later. Each case adds its own house, so the
 * suite runs on a shared database too.
 */
export type StaffListingsWorld = {
  /** Signed in as an owner, who may do every house write and sees private fields. */
  readonly staff: StaffApi;
  /** A valid new house in an active neighbourhood, as the dashboard form sends it. */
  readonly write: () => ListingWrite;
  /** A fresh key for each send, as `createIdempotencyKey` makes. */
  readonly newKey: () => string;
};

const failureOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
    return { code: 'resolved', details: undefined };
  } catch (error) {
    if (!isUplinkApiError(error)) throw error;
    return { code: error.code, details: error.details };
  }
};

const titled = (write: ListingWrite, en: string): ListingWrite => ({
  ...write,
  title: { ...write.title, en },
});

export const describeStaffListingsContract = (
  name: string,
  makeWorld: () => StaffListingsWorld,
) => {
  const added = async (world: StaffListingsWorld, write = world.write()): Promise<StaffListing> =>
    staffListingSchema.parse(
      await world.staff.createListing(write, { idempotencyKey: world.newKey() }),
    );

  describe(`${name}: staff listings contract`, () => {
    it('adds a draft once per key, with its code, and reads it back', async () => {
      const world = makeWorld();
      const write = world.write();
      const idempotencyKey = world.newKey();
      const first = staffListingSchema.parse(
        await world.staff.createListing(write, { idempotencyKey }),
      );
      expect(first).toMatchObject({ status: 'draft', version: 1, featured: null, photos: [] });
      const again = await world.staff.createListing(write, { idempotencyKey });
      expect(again.id).toBe(first.id);
      expect(staffListingSchema.parse(await world.staff.getListing(first.id))).toEqual(first);
    });

    it('answers a retried key with the house as it is now', async () => {
      const world = makeWorld();
      const write = world.write();
      const idempotencyKey = world.newKey();
      const first = await world.staff.createListing(write, { idempotencyKey });
      const listing = titled(write, 'Renamed since');
      await world.staff.saveListing(first.id, { version: 1, listing });
      const again = await world.staff.createListing(write, { idempotencyKey });
      expect(again).toMatchObject({ id: first.id, version: 2, title: listing.title });
    });

    it('saves nothing for a save that changes nothing, and refuses an old version', async () => {
      const world = makeWorld();
      const created = await added(world);
      const write = world.write();
      const same = await world.staff.saveListing(created.id, { version: 1, listing: write });
      expect(same.version).toBe(1);
      const saved = await world.staff.saveListing(created.id, {
        version: 1,
        listing: titled(write, 'Saved once'),
      });
      expect(saved).toMatchObject({ version: 2, title: { en: 'Saved once' } });
      const stale = await failureOf(
        world.staff.saveListing(created.id, { version: 1, listing: titled(write, 'Too late') }),
      );
      expect(stale.code).toBe('VERSION_CONFLICT');
    });

    it('keeps every price change in the history, newest first', async () => {
      const world = makeWorld();
      const created = await added(world);
      const price = { ...created.price, ours: created.price.ours - 100 };
      const saved = await world.staff.setListingPrices(created.id, { version: 1, price });
      expect(saved).toMatchObject({ version: 2, price: { ours: price.ours } });
      const again = await world.staff.setListingPrices(created.id, { version: 2, price });
      expect(again.version).toBe(2);
      const history = priceHistoryPageSchema.parse(
        await world.staff.listListingPrices(created.id, { limit: 50 }),
      );
      expect(history.items[0]).toMatchObject({
        field: 'ours',
        oldValue: created.price.ours,
        newValue: price.ours,
        currency: created.price.currency,
      });
      expect(history.items.at(-1)?.oldValue).toBeNull();
    });

    it('gives a Featured place only to a house on the market', async () => {
      const world = makeWorld();
      const created = await added(world);
      const featured = { until: new Date(Date.now() + 86_400_000).toISOString(), rank: 1 };
      const refused = await failureOf(
        world.staff.featureListing(created.id, { version: 1, featured }),
      );
      expect(refused).toMatchObject({
        code: 'VALIDATION_FAILED',
        details: { rule: 'featured_not_on_market' },
      });
      const unchanged = await world.staff.unfeatureListing(created.id, { version: 1 });
      expect(unchanged.version).toBe(1);
    });

    it('finds a house by its code or a title word, and pages with a cursor', async () => {
      const world = makeWorld();
      const word = `contract${world
        .newKey()
        .replace(/[^a-z0-9]/gi, '')
        .toLowerCase()}`;
      const one = await added(world, titled(world.write(), `${word} one`));
      const two = await added(world, titled(world.write(), `${word} two`));
      const byCode = await world.staff.listListings({ code: one.code }, { limit: 10 });
      expect(byCode.items.map(({ id }) => id)).toEqual([one.id]);
      const query = { q: word, sort: { by: 'code', order: 'desc' } } as const;
      const first = await world.staff.listListings(query, { limit: 1 });
      expect(first.items.map(({ id }) => id)).toEqual([two.id]);
      expect(first.nextCursor).not.toBeNull();
      const next = await world.staff.listListings(query, {
        limit: 1,
        cursor: first.nextCursor ?? '',
      });
      expect(next.items.map(({ id }) => id)).toEqual([one.id]);
      expect(next.nextCursor).toBeNull();
    });
  });
};
