import { describe, expect, it } from 'vitest';
import { LATER, NOW, savedListing } from '../../../../tests/support/listing-fixtures.ts';
import { isSameValue, listingDiff } from './listing-audit.ts';

describe('listing audit', () => {
  it('finds no change in the same house', () => {
    expect(listingDiff(savedListing(), savedListing())).toBeNull();
  });

  it('finds no change when only the order of the features moved', () => {
    const before = savedListing({ features: ['garden', 'parking'] });
    expect(listingDiff(before, { ...before, features: ['parking', 'garden'] })).toBeNull();
  });

  it('keeps only the fields that changed, with dates as text', () => {
    const before = savedListing({ status: 'published', featured: null });
    const after = { ...before, featured: { until: LATER, rank: 2 }, publishedAt: NOW };
    expect(listingDiff(before, after)).toEqual({
      before: { featured: null, publishedAt: null },
      after: {
        featured: { until: LATER.toISOString(), rank: 2 },
        publishedAt: NOW.toISOString(),
      },
    });
  });

  it('compares values whatever the order of their keys or a missing field', () => {
    expect(isSameValue({ a: 1, b: { c: 2 } }, { b: { c: 2 }, a: 1 })).toBe(true);
    expect(isSameValue({ a: 1, b: undefined }, { a: 1 })).toBe(true);
    expect(isSameValue(new Date(NOW), NOW)).toBe(true);
    expect(isSameValue({ a: 1 }, { a: 2 })).toBe(false);
  });
});
