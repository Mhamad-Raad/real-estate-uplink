import { describe, expect, it } from 'vitest';
import { isListingCode, listingCodeOf } from './listing-code.ts';
import { isAreaM2, isRoomCount } from './listing-facts.ts';
import { isAmount, isPositiveAmount, MAX_AMOUNT, toUsdCents } from './money.ts';

describe('money', () => {
  it('is a whole number of smallest units, never a float', () => {
    expect(isAmount(0)).toBe(true);
    expect(isAmount(MAX_AMOUNT)).toBe(true);
    expect(isAmount(MAX_AMOUNT + 1)).toBe(false);
    expect(isAmount(-1)).toBe(false);
    expect(isAmount(10.5)).toBe(false);
    expect(isAmount(Number.NaN)).toBe(false);
    expect(isAmount(Number.POSITIVE_INFINITY)).toBe(false);
  });

  it('is above zero where a price must be', () => {
    expect(isPositiveAmount(0)).toBe(false);
    expect(isPositiveAmount(1)).toBe(true);
  });

  it('keeps US cents and turns dinars into rounded cents', () => {
    expect(toUsdCents({ amount: 14_500_000, currency: 'USD' }, 1_500)).toBe(14_500_000);
    expect(toUsdCents({ amount: 150_000_000, currency: 'IQD' }, 1_500)).toBe(10_000_000);
    expect(toUsdCents({ amount: 1_000, currency: 'IQD' }, 1_310)).toBe(76);
  });

  it('refuses an exchange rate out of range', () => {
    const money = { amount: 1_000, currency: 'IQD' } as const;
    expect(() => toUsdCents(money, 0)).toThrow(RangeError);
    expect(() => toUsdCents(money, 99)).toThrow(RangeError);
    expect(() => toUsdCents(money, 1_310.5)).toThrow(RangeError);
  });
});

describe('listing codes', () => {
  it('write the sequence number with at least four digits', () => {
    expect(listingCodeOf(1)).toBe('UPL-0001');
    expect(listingCodeOf(123)).toBe('UPL-0123');
    expect(listingCodeOf(12_345)).toBe('UPL-12345');
    expect(listingCodeOf(999_999)).toBe('UPL-999999');
  });

  it('refuse numbers that make no code', () => {
    for (const number of [0, -1, 1.5, 1_000_000, Number.NaN]) {
      expect(() => listingCodeOf(number)).toThrow(RangeError);
    }
  });

  it('tell a code from other text', () => {
    expect(isListingCode('UPL-0123')).toBe(true);
    expect(isListingCode('UPL-123')).toBe(false);
    expect(isListingCode('upl-0123')).toBe(false);
    expect(isListingCode(' UPL-0123')).toBe(false);
  });
});

describe('rooms and areas', () => {
  it('count rooms from 0 to 30', () => {
    expect([0, 30].every(isRoomCount)).toBe(true);
    expect([-1, 31, 2.5].some(isRoomCount)).toBe(false);
  });

  it('measure areas in whole square metres from 10 to a million', () => {
    expect([10, 1_000_000].every(isAreaM2)).toBe(true);
    expect([9, 1_000_001, 120.5].some(isAreaM2)).toBe(false);
  });
});
