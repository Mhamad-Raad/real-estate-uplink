import { UplinkApiError } from '@uplink/api-client';
import { describe, expect, it } from 'vitest';
import { refusalReasonsOf, saveTroubleOf } from './refusal';

const failure = (...args: ConstructorParameters<typeof UplinkApiError>) =>
  new UplinkApiError(...args);

describe('a refused save', () => {
  it('names the house rule and the price problems the API sent', () => {
    const rule = failure('VALIDATION_FAILED', '', { details: { rule: 'area_archived' } });
    expect([saveTroubleOf(rule), refusalReasonsOf(rule)]).toEqual(['refused', ['area_archived']]);
    const price = failure('LISTING_PRICE_INVALID', '', {
      details: { problems: ['deal_locked', 'from_a_newer_api'] },
    });
    expect([saveTroubleOf(price), refusalReasonsOf(price)]).toEqual(['refused', ['deal_locked']]);
  });

  it('gives no reason for a rule it does not know', () => {
    const newer = failure('VALIDATION_FAILED', '', { details: { rule: 'from_a_newer_api' } });
    expect(refusalReasonsOf(newer)).toEqual([]);
    expect(refusalReasonsOf(failure('LISTING_PRICE_INVALID', ''))).toEqual([]);
  });

  it('tells a conflict, a role and trouble on the way apart', () => {
    expect(saveTroubleOf(failure('VERSION_CONFLICT', ''))).toBe('conflict');
    expect(saveTroubleOf(failure('FORBIDDEN', ''))).toBe('forbidden');
    expect(saveTroubleOf(failure('NETWORK', ''))).toBe('failed');
    expect(saveTroubleOf(new Error('?'))).toBe('failed');
  });
});
