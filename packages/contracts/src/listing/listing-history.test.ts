import { describe, expect, it } from 'vitest';
import {
  listingHistoryActionOf,
  listingHistoryChangeSchema,
  type ListingHistoryChange,
} from './listing-history.ts';

const money = (amount: number) => ({ amount, currency: 'USD' }) as const;
const ours: ListingHistoryChange = { field: 'ours', before: money(200), after: money(100) };
const status: ListingHistoryChange = { field: 'status', before: 'draft', after: 'in_review' };

describe('house history', () => {
  it.each<[string, ListingHistoryChange[], string]>([
    ['a status', [status, { field: 'featured' }], 'change_status'],
    ['a photographer', [{ field: 'photographer' }], 'assign'],
    ['only prices', [ours, { field: 'terms' }], 'change_price'],
    ['a price and the title', [ours, { field: 'title' }], 'update'],
    ['the title', [{ field: 'title' }], 'update'],
    ['nothing we name', [], 'update'],
  ])('calls a change of %s by its name', (_, changes, action) => {
    expect(listingHistoryActionOf(changes)).toBe(action);
  });

  it.each(['owner', 'internalNotes', 'title', 'location'])('takes no value for %s', (field) => {
    expect(listingHistoryChangeSchema.safeParse({ field }).success).toBe(true);
    expect(listingHistoryChangeSchema.safeParse({ field, after: 'secret' }).success).toBe(false);
  });
});
