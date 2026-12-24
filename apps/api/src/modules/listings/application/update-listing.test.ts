import { describe, expect, it } from 'vitest';
import {
  AREAS,
  cashPrice,
  LATER,
  listingWorld,
  listingWrite,
  MISSING_AREA_ID,
  NOW,
  savedListing,
  staff,
} from '../../../../tests/support/listing-fixtures.ts';
import {
  ForbiddenError,
  NotFoundError,
  VersionConflictError,
} from '../../../shared/kernel/errors.ts';
import { ListingPriceError } from '../domain/listing-errors.ts';
import { listingRowOf } from './listing-row.ts';
import { createUpdateListing } from './update-listing.ts';

const setup = (listing = savedListing()) => {
  const world = listingWorld();
  world.store.seed(listing);
  return { ...world, listing, update: createUpdateListing(world.deps) };
};

/** The saved house's fields as the dashboard sends them back. */
const writeOf = (listing = savedListing()) =>
  listingWrite({
    price: listing.price,
    areaId: listing.areaId,
    featured:
      listing.featured === null
        ? null
        : { until: listing.featured.until.toISOString(), rank: listing.featured.rank },
  });

describe('update listing', () => {
  it('saves new details at the next version, with an audit entry of what changed', async () => {
    const { store, listing, update } = setup();
    const title = { ckb: 'خانووی نوێ' };
    const saved = await update(staff('agent'), {
      id: listing.id,
      version: 3,
      listing: { ...writeOf(), title },
    });
    expect(saved).toMatchObject({ title, version: 4, updatedBy: 'agent-1', updatedAt: NOW });
    expect(store.state.listings.get(listing.id)).toEqual(saved);
    expect(store.state.history).toEqual([]);
    expect(store.state.audit).toEqual([
      expect.objectContaining({
        action: 'listing.update',
        entityId: listing.id,
        before: { title: listing.title },
        after: { title },
      }),
    ]);
  });

  it('locks the area before it writes', async () => {
    const { store, listing, update } = setup();
    await update(staff('agent'), {
      id: listing.id,
      version: 3,
      listing: { ...writeOf(), features: ['pool'] },
    });
    expect(store.steps).toEqual([
      `lock area ${AREAS.neighbourhood.id}`,
      `update ${listing.id}`,
      'audit listing.update',
    ]);
  });

  it('saves nothing when nothing changed', async () => {
    const { store, listing, update } = setup();
    const saved = await update(staff('agent'), { id: listing.id, version: 3, listing: writeOf() });
    expect(saved).toBe(listing);
    expect(store.steps).toEqual([`lock area ${AREAS.neighbourhood.id}`]);
    expect(store.state.audit).toEqual([]);
  });

  it('rewrites the worked-out columns when the place changes', async () => {
    const { store, listing, update } = setup();
    store.state.derived.set(listing.id, listingRowOf(listing).derived);
    const location = { lat: 36.1911, lng: 44.0092 };
    const saved = await update(staff('agent'), {
      id: listing.id,
      version: 3,
      listing: { ...writeOf(), location, locationPrecision: 'exact' },
    });
    expect(store.state.derived.get(listing.id)).toEqual(listingRowOf(saved).derived);
    expect(store.state.derived.get(listing.id)?.publicLocation).toEqual(location);
  });

  it('saves nothing for the same price when only the exchange rate moved', async () => {
    const price = {
      ...cashPrice,
      currency: 'IQD',
      official: 30_000_000,
      ours: 29_000_000,
    } as const;
    const { store, listing, update } = setup(savedListing({ price, priceUsdCents: 1_933_333 }));
    store.usdToIqd = 1600;
    const saved = await update(staff('agent'), {
      id: listing.id,
      version: 3,
      listing: writeOf(listing),
    });
    expect(saved).toBe(listing);
    expect(store.state.history).toEqual([]);
    expect(store.state.audit).toEqual([]);
  });

  it('keeps a changed price in the history', async () => {
    const { store, listing, update } = setup();
    const price = { ...cashPrice, ours: 14_000_000 };
    const saved = await update(staff('agent'), {
      id: listing.id,
      version: 3,
      listing: { ...writeOf(), price },
    });
    expect(saved).toMatchObject({ price, priceUsdCents: 14_000_000 });
    expect(store.state.history).toEqual([
      expect.objectContaining({ field: 'ours', oldValue: 14_500_000, newValue: 14_000_000 }),
    ]);
    expect(store.state.audit[0]).toMatchObject({
      before: { price: cashPrice, priceUsdCents: 14_500_000 },
      after: { price, priceUsdCents: 14_000_000 },
    });
  });

  it('refuses a broken price and saves nothing', async () => {
    const { store, listing, update } = setup();
    const price = { ...cashPrice, ours: cashPrice.official + 1 };
    const request = { id: listing.id, version: 3, listing: { ...writeOf(), price } };
    await expect(update(staff('agent'), request)).rejects.toThrow(ListingPriceError);
    expect(store.state.listings.get(listing.id)).toBe(listing);
  });

  it('lets an agent save a featured house without touching its Featured place', async () => {
    const featured = { until: LATER, rank: 2 };
    const { listing, update } = setup(savedListing({ featured }));
    const request = {
      id: listing.id,
      version: 3,
      listing: { ...writeOf(listing), title: { ckb: 'نوێ' } },
    };
    await expect(update(staff('agent'), request)).resolves.toMatchObject({ featured });
  });

  it('keeps an expired Featured place that comes back unchanged', async () => {
    const featured = { until: new Date('2026-12-01T00:00:00Z'), rank: 2 };
    const { listing, update } = setup(savedListing({ featured }));
    const request = {
      id: listing.id,
      version: 3,
      listing: { ...writeOf(listing), title: { ckb: 'نوێ' } },
    };
    await expect(update(staff('agent'), request)).resolves.toMatchObject({ featured });
  });

  it('lets only managers change the Featured place', async () => {
    const { store, listing, update } = setup(savedListing({ status: 'published' }));
    const featured = { until: LATER.toISOString(), rank: 1 };
    const request = { id: listing.id, version: 3, listing: { ...writeOf(), featured } };
    await expect(update(staff('agent'), request)).rejects.toThrow('Not allowed to listing.feature');
    expect(store.state.listings.get(listing.id)).toBe(listing);
    await expect(update(staff('owner'), request)).resolves.toMatchObject({
      featured: { until: LATER, rank: 1 },
    });
  });

  it('refuses an agent taking a house out of the Featured row, and changes nothing', async () => {
    const live = savedListing({ status: 'published', featured: { until: LATER, rank: 1 } });
    const { store, listing, update } = setup(live);
    const request = { id: listing.id, version: 3, listing: { ...writeOf(live), featured: null } };
    await expect(update(staff('agent'), request)).rejects.toThrow('Not allowed to listing.feature');
    expect(store.state.listings.get(listing.id)).toBe(listing);
    expect(store.state.audit).toEqual([]);
  });

  it('refuses a Featured place for a house not on the market', async () => {
    const { listing, update } = setup();
    const featured = { until: LATER.toISOString(), rank: 1 };
    const request = { id: listing.id, version: 3, listing: { ...writeOf(), featured } };
    await expect(update(staff('admin'), request)).rejects.toMatchObject({
      rule: 'featured_not_on_market',
    });
  });

  it('keeps the deal of a sold house', async () => {
    const { listing, update } = setup(savedListing({ status: 'sold', closedAt: NOW }));
    const price = { ...cashPrice, terms: { kind: 'rent', period: 'monthly' } } as const;
    const request = { id: listing.id, version: 3, listing: { ...writeOf(), price } };
    await expect(update(staff('agent'), request)).rejects.toMatchObject({
      problems: ['deal_locked'],
    });
  });

  it('refuses a stale version', async () => {
    const { listing, update } = setup();
    await expect(
      update(staff('agent'), { id: listing.id, version: 2, listing: writeOf() }),
    ).rejects.toThrow(VersionConflictError);
  });

  it('refuses when someone saved between the read and the write', async () => {
    const { store, listing, deps } = setup();
    // The row moved on after the read: the guarded update writes nothing.
    const racing = { ...deps.listings, update: () => Promise.resolve(false) };
    const update = createUpdateListing({ ...deps, listings: racing });
    const request = {
      id: listing.id,
      version: 3,
      listing: { ...writeOf(), title: { ckb: 'نوێ' } },
    };
    await expect(update(staff('agent'), request)).rejects.toThrow(VersionConflictError);
    expect(store.state.audit).toEqual([]);
    expect(store.units.undone).toBe(1);
  });

  it('refuses a house that does not exist', async () => {
    const { update } = setup();
    const request = { id: MISSING_AREA_ID, version: 1, listing: writeOf() };
    await expect(update(staff('agent'), request)).rejects.toThrow(NotFoundError);
  });

  it.each(['photographer', 'viewer'] as const)('refuses a %s', async (role) => {
    const { store, listing, update } = setup(savedListing({ photographerId: `${role}-1` }));
    const request = { id: listing.id, version: 3, listing: writeOf() };
    await expect(update(staff(role), request)).rejects.toThrow(ForbiddenError);
    expect(store.steps).toEqual([]);
  });

  describe('area rules (#74)', () => {
    it('refuses moving the house to an archived area', async () => {
      const { listing, update } = setup();
      const request = {
        id: listing.id,
        version: 3,
        listing: { ...writeOf(), areaId: AREAS.archived.id },
      };
      await expect(update(staff('agent'), request)).rejects.toMatchObject({
        rule: 'area_archived',
      });
    });

    it('lets a house keep its area, archived since', async () => {
      const { listing, update } = setup(savedListing({ areaId: AREAS.archived.id }));
      const request = {
        id: listing.id,
        version: 3,
        listing: { ...writeOf(listing), areaId: AREAS.archived.id, title: { ckb: 'نوێ' } },
      };
      await expect(update(staff('agent'), request)).resolves.toMatchObject({ version: 4 });
    });

    it('refuses moving the house to a governorate', async () => {
      const { listing, update } = setup();
      const request = {
        id: listing.id,
        version: 3,
        listing: { ...writeOf(), areaId: AREAS.governorate.id },
      };
      await expect(update(staff('agent'), request)).rejects.toMatchObject({
        rule: 'area_not_in_city',
      });
    });

    it('refuses moving the house to an area that does not exist', async () => {
      const { store, listing, update } = setup();
      const request = {
        id: listing.id,
        version: 3,
        listing: { ...writeOf(), areaId: MISSING_AREA_ID },
      };
      await expect(update(staff('agent'), request)).rejects.toMatchObject({
        code: 'VALIDATION_FAILED',
        rule: 'area_missing',
      });
      expect(store.state.listings.get(listing.id)).toBe(listing);
    });

    it('moves the house to another active area', async () => {
      const { store, listing, update } = setup();
      const request = {
        id: listing.id,
        version: 3,
        listing: { ...writeOf(), areaId: AREAS.city.id },
      };
      await expect(update(staff('agent'), request)).resolves.toMatchObject({
        areaId: AREAS.city.id,
      });
      expect(store.steps[0]).toBe(`lock area ${AREAS.city.id}`);
    });
  });
});
