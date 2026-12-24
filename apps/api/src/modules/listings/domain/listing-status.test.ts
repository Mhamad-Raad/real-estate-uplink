import { describe, expect, it } from 'vitest';
import {
  AREAS,
  cashPrice,
  PHOTO_IDS,
  savedListing,
} from '../../../../tests/support/listing-fixtures.ts';
import { ListingStatusError } from './listing-errors.ts';
import {
  ensureStatusChange,
  isClosed,
  nextStatuses,
  publishProblems,
  type PublishSubject,
} from './listing-status.ts';
import type { PlaceArea } from './listing-place.ts';
import type { ListingStatus } from './vocabulary.ts';

const rental = { ...cashPrice, terms: { kind: 'rent', period: 'monthly' } } as const;

const refusal = (
  listing: PublishSubject,
  to: ListingStatus,
  area: PlaceArea | null = AREAS.neighbourhood,
) => {
  try {
    ensureStatusChange(listing, to, area);
  } catch (error) {
    if (error instanceof ListingStatusError) return { details: error.details };
    throw error;
  }
  return 'allowed';
};

describe('status machine', () => {
  it.each<[ListingStatus, readonly ListingStatus[]]>([
    ['draft', ['in_review', 'archived']],
    ['in_review', ['published', 'rejected', 'archived']],
    ['rejected', ['draft', 'archived']],
    ['published', ['reserved', 'sold', 'archived']],
    ['reserved', ['published', 'sold', 'archived']],
    ['sold', ['archived']],
    ['rented', ['archived']],
    ['archived', []],
  ])('lets a house for sale go from %s to %j', (status, next) => {
    expect(nextStatuses(savedListing({ status }))).toEqual(next);
  });

  it('ends a rental rented, never sold', () => {
    expect(nextStatuses(savedListing({ status: 'published', price: rental }))).toEqual([
      'reserved',
      'rented',
      'archived',
    ]);
  });

  it('refuses a step the machine does not have', () => {
    const draft = savedListing({ status: 'draft' });
    expect(refusal(draft, 'published')).toEqual({
      details: { from: 'draft', to: 'published' },
    });
    expect(refusal(draft, 'draft')).toEqual({
      details: { from: 'draft', to: 'draft' },
    });
    const archived = savedListing({ status: 'archived' });
    expect(refusal(archived, 'draft')).not.toBe('allowed');
  });

  it('lets any live house be archived', () => {
    for (const status of ['draft', 'in_review', 'rejected', 'published', 'sold'] as const) {
      expect(refusal(savedListing({ status }), 'archived')).toBe('allowed');
    }
  });

  it('knows which houses are closed', () => {
    expect(isClosed('sold')).toBe(true);
    expect(isClosed('rented')).toBe(true);
    expect(isClosed('reserved')).toBe(false);
  });
});

describe('publish requirements', () => {
  const inReview = (overrides = {}) => savedListing({ status: 'in_review', ...overrides });

  it('pass a house with a title, a valid price, five photos and the agreement', () => {
    expect(publishProblems(inReview(), AREAS.neighbourhood)).toEqual([]);
    expect(refusal(inReview(), 'published')).toBe('allowed');
  });

  it('list everything still missing', () => {
    const bare = inReview({
      title: { ckb: '  ' },
      price: { ...cashPrice, ours: cashPrice.official + 1 },
      photoIds: PHOTO_IDS.slice(0, 4),
      ownerAgreementMediaId: null,
    });
    const all = ['title', 'price', 'photos', 'owner_agreement', 'area_archived'];
    expect(publishProblems(bare, AREAS.archived)).toEqual(all);
    expect(refusal(bare, 'published', AREAS.archived)).toEqual({
      details: { from: 'in_review', to: 'published', missing: all },
    });
  });

  it('refuse a house whose area was archived, or is gone', () => {
    const house = inReview({ areaId: AREAS.archived.id });
    expect(refusal(house, 'published', AREAS.archived)).toEqual({
      details: { from: 'in_review', to: 'published', missing: ['area_archived'] },
    });
    expect(refusal(house, 'published', null)).toEqual({
      details: { from: 'in_review', to: 'published', missing: ['area_archived'] },
    });
    const reserved = savedListing({ status: 'reserved', areaId: AREAS.archived.id });
    expect(refusal(reserved, 'published', AREAS.archived)).not.toBe('allowed');
    expect(refusal(reserved, 'sold', AREAS.archived)).toBe('allowed');
  });

  it('are checked again when a held house goes back on the market', () => {
    const reserved = savedListing({ status: 'reserved', photoIds: [] });
    expect(refusal(reserved, 'published')).toEqual({
      details: { from: 'reserved', to: 'published', missing: ['photos'] },
    });
  });

  it('do not hold back other steps', () => {
    const bare = inReview({ photoIds: [], ownerAgreementMediaId: null });
    expect(refusal(bare, 'rejected')).toBe('allowed');
  });
});
