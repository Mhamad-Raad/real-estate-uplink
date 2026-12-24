import { describe, expect, it } from 'vitest';
import {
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
