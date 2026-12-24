import { describe, expect, it } from 'vitest';
import { cashPrice } from '../../../../tests/support/listing-fixtures.ts';
import { ListingPriceError } from './listing-errors.ts';
import { dealOf, ensureValidPrice, priceProblems, type ListingPrice } from './listing-price.ts';
import { MAX_AMOUNT } from './money.ts';

const plan = (downPayment: number, monthlyPayment: number, months: number): ListingPrice => ({
  currency: 'USD',
  official: 12_000_000,
  ours: 10_000_000,
  terms: { kind: 'installments', downPayment, monthlyPayment, months },
});

describe('price rules', () => {
  it('accept our price below or equal to the official one', () => {
    expect(priceProblems(cashPrice)).toEqual([]);
    expect(priceProblems({ ...cashPrice, ours: cashPrice.official })).toEqual([]);
  });

  it('refuse our price above the official one', () => {
    expect(priceProblems({ ...cashPrice, ours: cashPrice.official + 1 })).toEqual([
      'ours_above_official',
    ]);
  });

  it('need both prices above zero, in whole units, in range', () => {
    for (const amount of [0, -5, 10.5, MAX_AMOUNT + 1]) {
      expect(priceProblems({ ...cashPrice, official: amount })).toEqual(['amount_invalid']);
      expect(priceProblems({ ...cashPrice, ours: amount })).toEqual(['amount_invalid']);
    }
  });

  it('accept a plan that pays at least our price, with a down payment below it', () => {
    expect(priceProblems(plan(2_000_000, 100_000, 80))).toEqual([]);
  });

  it('refuse a down payment that is not below our price', () => {
    expect(priceProblems(plan(10_000_000, 100_000, 12))).toEqual(['down_payment_not_below_ours']);
  });

  it('refuse a plan that pays less than our price', () => {
    expect(priceProblems(plan(2_000_000, 100_000, 79))).toEqual(['installments_below_ours']);
  });

  it('report every broken plan rule at once', () => {
    const price = { ...plan(30_000_000, 1, 1), ours: 30_000_000, official: 25_000_000 };
    expect(priceProblems(price)).toEqual(['ours_above_official', 'down_payment_not_below_ours']);
  });

  it('need plan amounts above zero and 1 to 360 whole months', () => {
    expect(priceProblems(plan(0, 100_000, 100))).toEqual(['amount_invalid']);
    expect(priceProblems(plan(2_000_000, 0.5, 100))).toEqual(['amount_invalid']);
    expect(priceProblems(plan(2_000_000, 100_000, 0))).toEqual(['months_invalid']);
    expect(priceProblems(plan(2_000_000, 100_000, 361))).toEqual(['months_invalid']);
    expect(priceProblems(plan(2_000_000, 100_000, 1.5))).toEqual(['months_invalid']);
  });

  it('let a rent leave out the deposit, but not send a bad one', () => {
    const rent = (deposit?: number): ListingPrice => ({
      currency: 'IQD',
      official: 900_000,
      ours: 850_000,
      terms: { kind: 'rent', period: 'monthly', deposit },
    });
    expect(priceProblems(rent())).toEqual([]);
    expect(priceProblems(rent(0))).toEqual([]);
    expect(priceProblems(rent(-1))).toEqual(['amount_invalid']);
  });
});

describe('ensureValidPrice', () => {
  it('passes a valid price through', () => {
    expect(ensureValidPrice(cashPrice)).toBe(cashPrice);
  });

  it('throws a price error with every problem', () => {
    const work = () => ensureValidPrice({ ...cashPrice, ours: cashPrice.official + 1 });
    expect(work).toThrow(ListingPriceError);
    expect(work).toThrow(
      expect.objectContaining({
        code: 'LISTING_PRICE_INVALID',
        kind: 'invalid',
        details: { problems: ['ours_above_official'] },
      }),
    );
  });
});

describe('dealOf', () => {
  it('is rent for rentals and sale for the rest', () => {
    expect(dealOf({ kind: 'rent', period: 'yearly' })).toBe('rent');
    expect(dealOf({ kind: 'cash' })).toBe('sale');
    expect(dealOf(plan(1, 1, 1).terms)).toBe('sale');
  });
});
