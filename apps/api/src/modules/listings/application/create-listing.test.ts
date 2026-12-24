import { describe, expect, it } from 'vitest';
import {
  AREAS,
  cashPrice,
  LATER,
  listingWorld,
  listingWrite,
  MISSING_AREA_ID,
  NOW,
  staff,
} from '../../../../tests/support/listing-fixtures.ts';
import { ForbiddenError } from '../../../shared/kernel/errors.ts';
import { PRIVATE_VALUE } from '../../audit/domain/audit-mask.ts';
import {
  ExchangeRateUnavailableError,
  ListingPriceError,
  ListingRuleError,
} from '../domain/listing-errors.ts';
import { createCreateListing } from './create-listing.ts';

const setup = () => {
  const world = listingWorld();
  return { ...world, create: createCreateListing(world.deps) };
};

describe('create listing', () => {
  it('saves a draft with its code, first price history and audit entry', async () => {
    const { store, create } = setup();
    const listing = await create(staff('agent'), listingWrite());
    expect(listing).toMatchObject({ code: 'UPL-0001', status: 'draft', version: 1 });
    expect(store.state.listings.get(listing.id)).toEqual(listing);
    expect(store.state.history).toEqual([
      expect.objectContaining({ field: 'official', oldValue: null, newValue: 15_000_000 }),
      expect.objectContaining({ field: 'ours', oldValue: null, newValue: 14_500_000 }),
    ]);
    expect(store.state.history[0]).toMatchObject({
      listingId: listing.id,
      currency: 'USD',
      changedBy: 'agent-1',
      changedAt: NOW,
    });
    const [entry] = store.state.audit;
    expect(entry).toMatchObject({
      action: 'listing.create',
      entity: 'listing',
      entityId: listing.id,
      actorId: 'agent-1',
      before: null,
      requestId: 'request-agent',
    });
    expect(entry?.after).toMatchObject({ code: 'UPL-0001', status: 'draft' });
  });

  it('keeps the owner and the internal notes out of the audit entry', async () => {
    const { store, create } = setup();
    await create(staff('agent'), listingWrite());
    expect(store.state.audit[0]?.after).toMatchObject({
      owner: { name: PRIVATE_VALUE, phone: PRIVATE_VALUE },
      internalNotes: PRIVATE_VALUE,
    });
    expect(JSON.stringify(store.state.audit)).not.toContain('+9647501234567');
  });

  it('locks the area before it writes anything, inside one unit of work', async () => {
    const { store, create } = setup();
    const listing = await create(staff('agent'), listingWrite());
    expect(store.steps).toEqual([
      `lock area ${AREAS.neighbourhood.id}`,
      'nextIdentity',
      `insert ${listing.id}`,
      'price history',
      'audit listing.create',
    ]);
    expect(store.units).toEqual({ started: 1, undone: 0 });
  });

  it('gives each house the next code', async () => {
    const { create } = setup();
    await create(staff('agent'), listingWrite());
    const second = await create(staff('admin'), listingWrite());
    expect(second.code).toBe('UPL-0002');
  });

  it('works out US cents at the current exchange rate', async () => {
    const { store, create } = setup();
    store.usdToIqd = 1_400;
    const price = {
      currency: 'IQD',
      official: 300_000_000,
      ours: 280_000_000,
      terms: { kind: 'cash' },
    } as const;
    expect((await create(staff('agent'), listingWrite({ price }))).priceUsdCents).toBe(20_000_000);
  });

  it.each(['photographer', 'viewer'] as const)('refuses a %s', async (role) => {
    const { store, create } = setup();
    await expect(create(staff(role), listingWrite())).rejects.toThrow(ForbiddenError);
    expect(store.steps).toEqual([]);
  });

  it('refuses a featured new house before it takes a code: it is a draft', async () => {
    const { store, create } = setup();
    const featured = { until: LATER.toISOString(), rank: 1 };
    await expect(create(staff('admin'), listingWrite({ featured }))).rejects.toMatchObject({
      rule: 'featured_not_on_market',
    });
    expect(store.steps).toEqual([]);
  });

  it('refuses a broken house before it takes a code', async () => {
    const { store, create } = setup();
    const price = { ...cashPrice, ours: cashPrice.official + 1 };
    await expect(create(staff('agent'), listingWrite({ price }))).rejects.toThrow(
      ListingPriceError,
    );
    const features = ['garden' as const, 'garden' as const];
    await expect(create(staff('agent'), listingWrite({ features }))).rejects.toThrow(
      ListingRuleError,
    );
    expect(store.steps).toEqual([]);
    expect(store.state.lastCodeNumber).toBe(0);
  });

  it.each([
    ['a governorate', AREAS.governorate.id, 'area_not_in_city'],
    ['an archived area', AREAS.archived.id, 'area_archived'],
  ])('refuses %s and saves nothing', async (_name, areaId, rule) => {
    const { store, create } = setup();
    await expect(create(staff('agent'), listingWrite({ areaId }))).rejects.toMatchObject({ rule });
    expect(store.state.listings.size).toBe(0);
    expect(store.state.audit).toEqual([]);
    expect(store.locked.size).toBe(0);
  });

  it('refuses an area that does not exist, as a broken rule', async () => {
    const { store, create } = setup();
    await expect(
      create(staff('agent'), listingWrite({ areaId: MISSING_AREA_ID })),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED', rule: 'area_missing' });
    expect(store.state.listings.size).toBe(0);
  });

  it('accepts a city itself as the area', async () => {
    const { create } = setup();
    const listing = await create(staff('agent'), listingWrite({ areaId: AREAS.city.id }));
    expect(listing.areaId).toBe(AREAS.city.id);
  });

  it('answers 503 and takes no code while the exchange rate is not set up (#76)', async () => {
    const { store, deps } = setup();
    const unavailable = () => Promise.reject(new ExchangeRateUnavailableError());
    const create = createCreateListing({ ...deps, exchangeRate: { usdToIqd: unavailable } });
    await expect(create(staff('agent'), listingWrite())).rejects.toMatchObject({
      kind: 'unavailable',
      logOnce: true,
    });
    expect(store.state.lastCodeNumber).toBe(0);
    expect(store.state.listings.size).toBe(0);
  });

  it('undoes the house and its history when the audit entry fails', async () => {
    const { store, deps } = setup();
    const create = createCreateListing({
      ...deps,
      audit: { ...deps.audit, recordStaffWrite: () => Promise.reject(new Error('database down')) },
    });
    await expect(create(staff('agent'), listingWrite())).rejects.toThrow('database down');
    expect(store.state.listings.size).toBe(0);
    expect(store.state.history).toEqual([]);
    expect(store.units).toEqual({ started: 1, undone: 1 });
  });
});
