import { describe, expect, it } from 'vitest';
import {
  AREAS,
  LATER,
  listingWorld,
  NOW,
  savedListing,
  staff,
} from '../../../../tests/support/listing-fixtures.ts';
import { ForbiddenError, VersionConflictError } from '../../../shared/kernel/errors.ts';
import type { StaffRole } from '../../../shared/kernel/permissions/index.ts';
import { ListingStatusError } from '../domain/listing-errors.ts';
import type { ListingStatus } from '../domain/vocabulary.ts';
import { createChangeListingStatus, statusAction } from './change-listing-status.ts';

const setup = (listing = savedListing()) => {
  const world = listingWorld();
  world.store.seed(listing);
  return { ...world, listing, changeStatus: createChangeListingStatus(world.deps) };
};

const move = async (role: StaffRole, from: ListingStatus, to: ListingStatus) => {
  const { listing, changeStatus } = setup(savedListing({ status: from }));
  return changeStatus(staff(role), { id: listing.id, version: 3, status: to });
};

describe('change listing status', () => {
  it('publishes a ready house, with an audit entry', async () => {
    const { store, listing, changeStatus } = setup(savedListing({ status: 'in_review' }));
    const saved = await changeStatus(staff('admin'), {
      id: listing.id,
      version: 3,
      status: 'published',
    });
    expect(saved).toMatchObject({ status: 'published', publishedAt: NOW, version: 4 });
    expect(store.state.audit[0]).toMatchObject({
      action: 'listing.changeStatus',
      before: { status: 'in_review', publishedAt: null },
      after: { status: 'published', publishedAt: NOW.toISOString() },
    });
    expect(store.state.history).toEqual([]);
  });

  it('refuses to publish a house that is not ready, and says what is missing', async () => {
    const { store, listing, changeStatus } = setup(
      savedListing({ status: 'in_review', photoIds: [], ownerAgreementMediaId: null }),
    );
    const work = changeStatus(staff('owner'), { id: listing.id, version: 3, status: 'published' });
    await expect(work).rejects.toThrow(ListingStatusError);
    await expect(work).rejects.toMatchObject({ missing: ['photos', 'owner_agreement'] });
    expect(store.state.listings.get(listing.id)).toBe(listing);
  });

  it('reads the area under its lock before it writes', async () => {
    const { store, listing, changeStatus } = setup(savedListing({ status: 'in_review' }));
    await changeStatus(staff('admin'), { id: listing.id, version: 3, status: 'published' });
    expect(store.steps).toEqual([
      `lock area ${AREAS.neighbourhood.id}`,
      `update ${listing.id}`,
      'audit listing.changeStatus',
    ]);
  });

  it('refuses to publish a house whose area was archived', async () => {
    const house = savedListing({ status: 'reserved', areaId: AREAS.archived.id });
    const { listing, changeStatus } = setup(house);
    await expect(
      changeStatus(staff('admin'), { id: listing.id, version: 3, status: 'published' }),
    ).rejects.toMatchObject({ missing: ['area_archived'] });
    await expect(
      changeStatus(staff('admin'), { id: listing.id, version: 3, status: 'sold' }),
    ).resolves.toMatchObject({ status: 'sold' });
  });

  it('refuses to publish when a photo was removed after the read', async () => {
    const { store, listing, deps } = setup(savedListing({ status: 'in_review' }));
    // The media module removed a photo meanwhile, which bumped the version.
    const listings = {
      ...deps.listings,
      findById: async (id: string) => {
        const read = await deps.listings.findById(id);
        store.seed(savedListing({ status: 'in_review', photoIds: [], version: 4 }));
        return read;
      },
    };
    const changeStatus = createChangeListingStatus({ ...deps, listings });
    await expect(
      changeStatus(staff('admin'), { id: listing.id, version: 3, status: 'published' }),
    ).rejects.toThrow(VersionConflictError);
    expect(store.state.audit).toEqual([]);
  });

  it('frees the Featured place when the house is archived', async () => {
    const featured = { until: LATER, rank: 1 };
    const { store, listing, changeStatus } = setup(savedListing({ status: 'published', featured }));
    const saved = await changeStatus(staff('admin'), {
      id: listing.id,
      version: 3,
      status: 'archived',
    });
    expect(saved).toMatchObject({ status: 'archived', featured: null });
    expect(store.state.audit[0]).toMatchObject({
      before: { status: 'published', featured: { until: LATER.toISOString(), rank: 1 } },
      after: { status: 'archived', featured: null },
    });
  });

  it('refuses a step the machine does not have', async () => {
    await expect(move('admin', 'draft', 'sold')).rejects.toThrow(ListingStatusError);
    await expect(move('admin', 'archived', 'draft')).rejects.toThrow(ListingStatusError);
  });

  it.each<[ListingStatus, ListingStatus]>([
    ['draft', 'in_review'],
    ['rejected', 'draft'],
    ['published', 'reserved'],
    ['reserved', 'sold'],
  ])('lets an agent move a house from %s to %s', async (from, to) => {
    await expect(move('agent', from, to)).resolves.toMatchObject({ status: to });
  });

  it.each<[ListingStatus, ListingStatus]>([
    ['in_review', 'published'],
    ['reserved', 'published'],
    ['in_review', 'rejected'],
    ['published', 'archived'],
  ])('keeps the move from %s to %s to managers', async (from, to) => {
    await expect(move('agent', from, to)).rejects.toThrow(ForbiddenError);
    await expect(move('admin', from, to)).resolves.toMatchObject({ status: to });
  });

  it.each(['photographer', 'viewer'] as const)('refuses a %s', async (role) => {
    const { listing, changeStatus } = setup(savedListing({ photographerId: `${role}-1` }));
    await expect(
      changeStatus(staff(role), { id: listing.id, version: 3, status: 'in_review' }),
    ).rejects.toThrow(ForbiddenError);
  });

  it('refuses a stale version', async () => {
    const { listing, changeStatus } = setup();
    await expect(
      changeStatus(staff('agent'), { id: listing.id, version: 1, status: 'in_review' }),
    ).rejects.toThrow(VersionConflictError);
  });

  it('maps every status to the permission it needs', () => {
    expect(statusAction('published')).toBe('listing.publish');
    expect(statusAction('rejected')).toBe('listing.publish');
    expect(statusAction('archived')).toBe('listing.archive');
    for (const status of ['draft', 'in_review', 'reserved', 'sold', 'rented'] as const) {
      expect(statusAction(status)).toBe('listing.edit');
    }
  });
});
