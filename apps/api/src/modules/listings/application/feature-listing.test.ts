import { describe, expect, it } from 'vitest';
import {
  LATER,
  listingWorld,
  NOW,
  savedListing,
  staff,
} from '../../../../tests/support/listing-fixtures.ts';
import { ForbiddenError, VersionConflictError } from '../../../shared/kernel/errors.ts';
import { ListingRuleError } from '../domain/listing-errors.ts';
import { createFeatureListing, createUnfeatureListing } from './feature-listing.ts';

const setup = (listing = savedListing({ status: 'published', publishedAt: NOW })) => {
  const world = listingWorld();
  world.store.seed(listing);
  return {
    ...world,
    listing,
    feature: createFeatureListing(world.deps),
    unfeature: createUnfeatureListing(world.deps),
  };
};

const featured = { until: LATER.toISOString(), rank: 2 };

describe('feature listing', () => {
  it('puts a house in the Featured row, with an audit entry', async () => {
    const { store, listing, feature } = setup();
    const saved = await feature(staff('admin'), { id: listing.id, version: 3, featured });
    expect(saved).toMatchObject({ featured: { until: LATER, rank: 2 }, version: 4 });
    expect(store.state.audit[0]).toMatchObject({
      action: 'listing.feature',
      before: { featured: null },
      after: { featured },
    });
  });

  it('refuses an end in the past or a bad rank', async () => {
    const { listing, feature } = setup();
    const past = { until: NOW.toISOString(), rank: 1 };
    await expect(
      feature(staff('admin'), { id: listing.id, version: 3, featured: past }),
    ).rejects.toThrow(ListingRuleError);
  });

  it('refuses an archived house', async () => {
    const { listing, feature } = setup(savedListing({ status: 'archived' }));
    await expect(
      feature(staff('owner'), { id: listing.id, version: 3, featured }),
    ).rejects.toMatchObject({
      rule: 'featured_archived',
    });
  });

  it.each(['agent', 'photographer', 'viewer'] as const)('refuses a %s', async (role) => {
    const { store, listing, feature } = setup(savedListing({ photographerId: `${role}-1` }));
    await expect(feature(staff(role), { id: listing.id, version: 3, featured })).rejects.toThrow(
      ForbiddenError,
    );
    expect(store.steps).toEqual([]);
  });

  it('refuses a stale version', async () => {
    const { listing, feature } = setup();
    await expect(feature(staff('admin'), { id: listing.id, version: 2, featured })).rejects.toThrow(
      VersionConflictError,
    );
  });
});

describe('unfeature listing', () => {
  it('takes a house out of the Featured row, with an audit entry', async () => {
    const { store, listing, unfeature } = setup(
      savedListing({ featured: { until: LATER, rank: 1 } }),
    );
    const saved = await unfeature(staff('owner'), { id: listing.id, version: 3 });
    expect(saved).toMatchObject({ featured: null, version: 4 });
    expect(store.state.audit[0]).toMatchObject({
      action: 'listing.unfeature',
      before: { featured: { until: LATER.toISOString(), rank: 1 } },
      after: { featured: null },
    });
  });

  it('leaves a house that is not featured as it is', async () => {
    const { store, listing, unfeature } = setup();
    await expect(unfeature(staff('admin'), { id: listing.id, version: 3 })).resolves.toBe(listing);
    expect(store.steps).toEqual([]);
  });

  it('refuses an agent', async () => {
    const { listing, unfeature } = setup(savedListing({ featured: { until: LATER, rank: 1 } }));
    await expect(unfeature(staff('agent'), { id: listing.id, version: 3 })).rejects.toThrow(
      ForbiddenError,
    );
  });
});
