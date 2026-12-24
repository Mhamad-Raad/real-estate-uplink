import { describe, expect, it } from 'vitest';
import { ListingRuleError } from './listing-errors.ts';
import { ensureValidFacts, factProblems, type Facts } from './listing-facts.ts';

const house: Facts = { bedrooms: 3, bathrooms: 2, sizeM2: 200, landM2: 300, furnished: false };
const apartment: Facts = {
  bedrooms: 2,
  bathrooms: 1,
  sizeM2: 110,
  floorNumber: 4,
  furnished: true,
};

const ruleOf = (...args: Parameters<typeof ensureValidFacts>) => {
  try {
    ensureValidFacts(...args);
  } catch (error) {
    if (error instanceof ListingRuleError) return error.rule;
    throw error;
  }
  return 'none';
};

describe('fact rules', () => {
  it('accept facts that fit the type', () => {
    expect(factProblems('house', house)).toEqual([]);
    expect(factProblems('apartment', apartment)).toEqual([]);
    expect(factProblems('farm', { sizeM2: 100, landM2: 5_000, furnished: false })).toEqual([]);
  });

  it('give a floor number only to apartments', () => {
    expect(factProblems('house', { ...house, floorNumber: 0 })).toEqual([
      'floor_number_not_apartment',
    ]);
  });

  it('give apartments no land', () => {
    expect(factProblems('apartment', { ...apartment, landM2: 50 })).toEqual(['land_on_apartment']);
  });

  it('need bedrooms and bathrooms for everything but farms', () => {
    const bare = { sizeM2: 100, furnished: false };
    expect(factProblems('house', bare)).toEqual(['bedrooms_missing', 'bathrooms_missing']);
    expect(factProblems('farm', bare)).toEqual([]);
  });

  it.each<[string, Partial<Facts>]>([
    ['bedrooms', { bedrooms: 31 }],
    ['bathrooms', { bathrooms: -1 }],
    ['size', { sizeM2: 9 }],
    ['size', { sizeM2: 120.5 }],
    ['land', { landM2: 1_000_001 }],
    ['floors', { floors: 0 }],
    ['year built', { yearBuilt: 1899 }],
  ])('keep %s in range', (_name, change) => {
    expect(factProblems('house', { ...house, ...change })).toEqual(['fact_out_of_range']);
  });

  it('keep the floor number in range', () => {
    expect(factProblems('apartment', { ...apartment, floorNumber: -4 })).toEqual([
      'fact_out_of_range',
    ]);
    expect(factProblems('apartment', { ...apartment, floorNumber: -3 })).toEqual([]);
  });
});

describe('ensureValidFacts', () => {
  it('passes facts that fit and features listed once', () => {
    expect(ruleOf('house', house, ['garden', 'pool'])).toBe('none');
    expect(ruleOf('house', house, [])).toBe('none');
  });

  it('throws the first broken rule', () => {
    expect(ruleOf('apartment', { ...apartment, landM2: 50 }, [])).toBe('land_on_apartment');
  });

  it('refuses a feature listed twice', () => {
    expect(ruleOf('house', house, ['garden', 'garden'])).toBe('feature_twice');
  });
});
