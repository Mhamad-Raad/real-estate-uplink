import { describe, expect, it } from 'vitest';
import {
  cashPrice,
  listingWorld,
  NOW,
  savedListing,
  staff,
} from '../../../../tests/support/listing-fixtures.ts';
import { ForbiddenError, VersionConflictError } from '../../../shared/kernel/errors.ts';
import { ListingPriceError } from '../domain/listing-errors.ts';
import { createSetListingPrices } from './set-listing-prices.ts';

const setup = (listing = savedListing()) => {
  const world = listingWorld();
  world.store.seed(listing);
  return { ...world, listing, setPrices: createSetListingPrices(world.deps) };
};

const plan = {
  ...cashPrice,
  terms: { kind: 'installments', downPayment: 3_000_000, monthlyPayment: 100_000, months: 120 },
} as const;

describe('set listing prices', () => {
  it('saves the price, its history and an audit entry together', async () => {
    const { store, listing, setPrices } = setup();
    const saved = await setPrices(staff('agent'), { id: listing.id, version: 3, price: plan });
    expect(saved).toMatchObject({ price: plan, version: 4 });
    expect(store.state.history).toEqual([
      {
        listingId: listing.id,
        field: 'downPayment',
        oldValue: null,
        newValue: 3_000_000,
        currency: 'USD',
        deal: 'sale',
        rentPeriod: null,
        changedBy: 'agent-1',
        changedAt: NOW,
      },
      expect.objectContaining({ field: 'monthlyPayment', newValue: 100_000 }),
      expect.objectContaining({ field: 'months', newValue: 120 }),
    ]);
    expect(store.state.audit[0]).toMatchObject({
      action: 'listing.setPrices',
      before: { price: cashPrice },
      after: { price: plan },
    });
    expect(store.steps).toEqual([
      `update ${listing.id}`,
      'price history',
      'audit listing.setPrices',
    ]);
  });

  it('follows the current exchange rate for US cents', async () => {
    const { store, listing, setPrices } = setup();
    store.usdToIqd = 1_250;
    const price = {
      currency: 'IQD',
      official: 250_000_000,
      ours: 250_000_000,
      terms: { kind: 'cash' },
    } as const;
    const saved = await setPrices(staff('admin'), { id: listing.id, version: 3, price });
    expect(saved.priceUsdCents).toBe(20_000_000);
  });

  it('saves nothing when the price is the same, even after the rate moved', async () => {
    const { store, listing, setPrices } = setup();
    store.usdToIqd = 1_300;
    const saved = await setPrices(staff('agent'), {
      id: listing.id,
      version: 3,
      price: { ...cashPrice },
    });
    expect(saved).toBe(listing);
    expect(store.steps).toEqual([]);
  });

  it('refuses a broken price', async () => {
    const { store, listing, setPrices } = setup();
    const price = { ...plan, terms: { ...plan.terms, downPayment: cashPrice.ours } };
    await expect(setPrices(staff('agent'), { id: listing.id, version: 3, price })).rejects.toThrow(
      ListingPriceError,
    );
    expect(store.state.history).toEqual([]);
  });

  it('refuses a new price on an archived house and saves nothing', async () => {
    const { store, listing, setPrices } = setup(savedListing({ status: 'archived' }));
    const price = { ...cashPrice, ours: 14_000_000 };
    await expect(
      setPrices(staff('agent'), { id: listing.id, version: 3, price }),
    ).rejects.toMatchObject({ problems: ['listing_archived'] });
    expect(store.state.listings.get(listing.id)).toBe(listing);
    expect(store.state.history).toEqual([]);
  });

  it('keeps the deal of a sold house', async () => {
    const { listing, setPrices } = setup(savedListing({ status: 'sold', closedAt: NOW }));
    const price = { ...cashPrice, terms: { kind: 'rent', period: 'yearly' } } as const;
    await expect(
      setPrices(staff('admin'), { id: listing.id, version: 3, price }),
    ).rejects.toMatchObject({
      problems: ['deal_locked'],
    });
  });

  it('refuses a stale version', async () => {
    const { listing, setPrices } = setup();
    await expect(
      setPrices(staff('agent'), { id: listing.id, version: 4, price: plan }),
    ).rejects.toThrow(VersionConflictError);
  });

  it.each(['photographer', 'viewer'] as const)('refuses a %s', async (role) => {
    const { listing, setPrices } = setup(savedListing({ photographerId: `${role}-1` }));
    await expect(
      setPrices(staff(role), { id: listing.id, version: 3, price: plan }),
    ).rejects.toThrow(ForbiddenError);
  });

  it('undoes the price when the history cannot be written', async () => {
    const { store, listing, deps } = setup();
    const setPrices = createSetListingPrices({
      ...deps,
      priceHistory: { append: () => Promise.reject(new Error('database down')) },
    });
    await expect(
      setPrices(staff('agent'), { id: listing.id, version: 3, price: plan }),
    ).rejects.toThrow('database down');
    expect(store.state.listings.get(listing.id)).toBe(listing);
    expect(store.state.audit).toEqual([]);
  });
});
