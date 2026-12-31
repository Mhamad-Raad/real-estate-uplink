import { describe, expect, it } from 'vitest';
import { savedListing } from '../../../../tests/support/listing-fixtures.ts';
import { ListingRuleError } from './listing-errors.ts';
import { canTakeHouses, type HousePhotographer, withPhotographer } from './listing-photographer.ts';

const member = (overrides: Partial<HousePhotographer> = {}): HousePhotographer => ({
  id: 'photographer-1',
  name: 'Sample Photographer',
  role: 'photographer',
  isActive: true,
  ...overrides,
});

describe('the photographer of a house', () => {
  it('is an active photographer', () => {
    expect(canTakeHouses(member())).toBe(true);
    expect(canTakeHouses(member({ isActive: false }))).toBe(false);
    for (const role of ['owner', 'admin', 'agent', 'viewer'] as const) {
      expect(canTakeHouses(member({ role }))).toBe(false);
    }
  });

  it('is set, replaced and taken away, and nothing else of the house changes', () => {
    const house = savedListing();
    const assigned = withPhotographer(house, member());
    expect(assigned).toEqual({ ...house, photographerId: 'photographer-1' });
    expect(withPhotographer(assigned, member({ id: 'other' })).photographerId).toBe('other');
    expect(withPhotographer(assigned, null)).toEqual(house);
  });

  it('is refused when they cannot take houses', () => {
    for (const wrong of [member({ isActive: false }), member({ role: 'agent' })]) {
      expect(() => withPhotographer(savedListing(), wrong)).toThrow(ListingRuleError);
    }
  });
});
