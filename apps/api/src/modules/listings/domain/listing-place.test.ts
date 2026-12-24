import { describe, expect, it } from 'vitest';
import { AREAS } from '../../../../tests/support/listing-fixtures.ts';
import { NotFoundError } from '../../../shared/kernel/errors.ts';
import { ListingRuleError } from './listing-errors.ts';
import { ensurePlace } from './listing-place.ts';

const ruleOf = (work: () => unknown) => {
  try {
    work();
  } catch (error) {
    if (error instanceof ListingRuleError) return error.rule;
    throw error;
  }
  return 'none';
};

describe('place rules (#74)', () => {
  it('put a house in a city or a neighbourhood', () => {
    expect(ensurePlace(AREAS.city, null)).toBe(AREAS.city);
    expect(ensurePlace(AREAS.neighbourhood, null)).toBe(AREAS.neighbourhood);
  });

  it('never in a governorate', () => {
    expect(ruleOf(() => ensurePlace(AREAS.governorate, null))).toBe('area_not_in_city');
  });

  it('refuse an area that does not exist', () => {
    expect(() => ensurePlace(null, null)).toThrow(NotFoundError);
  });

  it('refuse an archived area for a new house', () => {
    expect(ruleOf(() => ensurePlace(AREAS.archived, null))).toBe('area_archived');
  });

  it('refuse moving a house into an archived area', () => {
    const current = { areaId: AREAS.neighbourhood.id };
    expect(ruleOf(() => ensurePlace(AREAS.archived, current))).toBe('area_archived');
  });

  it('let a house keep the area it has, archived since', () => {
    expect(ensurePlace(AREAS.archived, { areaId: AREAS.archived.id })).toBe(AREAS.archived);
  });
});
