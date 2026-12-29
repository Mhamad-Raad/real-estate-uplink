import { listingFiltersSchema, type ListingFiltersInput } from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import { InvalidCursorError } from './listing-cursor.ts';
import { decodePublicCursor, encodePublicCursor } from './public-listing-cursor.ts';

const cityId = '00000000-0000-7000-8000-0000000000a2';
const search = (filters: Partial<ListingFiltersInput> = {}) =>
  listingFiltersSchema.parse({ cityId, ...filters });
const publishedAt = 1_798_000_000_123_456;
const at = { sortValue: null, publishedAt, code: 'UPL-0001' };

const changed = (cursor: string, change: object) => {
  const position = JSON.parse(Buffer.from(cursor, 'base64url').toString()) as object;
  return Buffer.from(JSON.stringify({ ...position, ...change })).toString('base64url');
};

describe('public listing cursors', () => {
  it('keeps the place in its own search', () => {
    const newest = search();
    expect(decodePublicCursor(newest, encodePublicCursor(newest, at))).toEqual(at);
    const hot = search({ sort: 'hot' });
    const scored = { ...at, sortValue: 12.375 };
    expect(decodePublicCursor(hot, encodePublicCursor(hot, scored))).toEqual(scored);
    expect(decodePublicCursor(newest, undefined)).toBeNull();
  });

  it.each<Partial<ListingFiltersInput>>([
    { sort: 'price_asc' },
    { deal: 'rent' },
    { q: 'garden' },
    { cityId: '00000000-0000-7000-8000-0000000000a9' },
  ])('is refused by another search: %o', (other) => {
    const cursor = encodePublicCursor(search(), at);
    expect(() => decodePublicCursor(search(other), cursor)).toThrow(InvalidCursorError);
  });

  it.each([
    { sortValue: null },
    { sortValue: '1' },
    { sortValue: 1.5 },
    { publishedAt: 'yesterday' },
    { code: "x' or 1=1" },
  ])('is refused when it was changed to %o', (change) => {
    const prices = search({ sort: 'price_asc' });
    const cursor = encodePublicCursor(prices, { ...at, sortValue: 5 });
    expect(() => decodePublicCursor(prices, changed(cursor, change))).toThrow(InvalidCursorError);
  });
});
