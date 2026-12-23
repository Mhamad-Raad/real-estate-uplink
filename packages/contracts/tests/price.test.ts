import { describe, expect, it } from 'vitest';
import {
  dealOf,
  paymentOf,
  presentPrice,
  priceProblems,
  publicPriceSchema,
  staffPriceSchema,
  type StaffPrice,
} from '../src/index.ts';

const cash: StaffPrice = {
  currency: 'USD',
  official: 24_000_000,
  ours: 22_800_000,
  terms: { kind: 'cash' },
};
const installments = (downPayment: number, monthlyPayment: number, months = 60): StaffPrice => ({
  currency: 'USD',
  official: 9_500_000,
  ours: 9_000_000,
  terms: { kind: 'installments', downPayment, monthlyPayment, months },
});

describe('price rules', () => {
  it('accepts our price at or below the official price', () => {
    expect(staffPriceSchema.safeParse(cash).success).toBe(true);
    expect(staffPriceSchema.safeParse({ ...cash, ours: cash.official }).success).toBe(true);
  });

  it('refuses our price above the official price', () => {
    const result = staffPriceSchema.safeParse({ ...cash, ours: cash.official + 1 });
    expect(result.error?.issues.map(({ path }) => path)).toEqual([['ours']]);
  });

  it('names each broken rule with a code screens can put in words', () => {
    const result = staffPriceSchema.safeParse({ ...cash, ours: cash.official + 1 });
    const [issue] = result.error?.issues ?? [];
    expect(issue?.code === 'custom' && issue.params).toEqual({ problem: 'ours_above_official' });
    expect(priceProblems(installments(9_000_000, 1)).map(({ code }) => code)).toEqual([
      'down_payment_not_below_ours',
    ]);
    expect(priceProblems(installments(3_000_000, 99_999)).map(({ code }) => code)).toEqual([
      'installments_below_ours',
    ]);
  });

  it.each([0, -100, 1.5])('refuses an amount of %s', (amount) => {
    expect(staffPriceSchema.safeParse({ ...cash, ours: amount }).success).toBe(false);
    expect(staffPriceSchema.safeParse({ ...cash, official: amount }).success).toBe(false);
  });

  it('accepts installments that add up to exactly our price', () => {
    expect(priceProblems(installments(3_000_000, 100_000))).toEqual([]);
  });

  it('refuses installments that pay less than our price', () => {
    expect(priceProblems(installments(3_000_000, 99_999)).map(({ path }) => path)).toEqual([
      ['terms', 'monthlyPayment'],
    ]);
  });

  it('refuses a down payment of our price or more', () => {
    expect(priceProblems(installments(9_000_000, 1)).map(({ path }) => path)).toEqual([
      ['terms', 'downPayment'],
    ]);
  });

  it.each([
    { downPayment: 0, monthlyPayment: 100_000, months: 60 },
    { downPayment: 3_000_000, monthlyPayment: 0, months: 60 },
    { downPayment: 3_000_000, monthlyPayment: 100_000, months: 0 },
    { downPayment: 3_000_000, monthlyPayment: 100_000, months: 361 },
  ])('refuses installments with a missing part: %o', (terms) => {
    const price = { ...installments(1, 1), terms: { kind: 'installments', ...terms } };
    expect(staffPriceSchema.safeParse(price).success).toBe(false);
  });

  it('needs a period for rent', () => {
    const rent = { currency: 'IQD', official: 1_300_000, ours: 1_200_000 };
    expect(staffPriceSchema.safeParse({ ...rent, terms: { kind: 'rent' } }).success).toBe(false);
    expect(
      staffPriceSchema.safeParse({ ...rent, terms: { kind: 'rent', period: 'monthly' } }).success,
    ).toBe(true);
  });

  it('names the deal and the payment from the terms', () => {
    expect([dealOf(cash.terms), paymentOf(cash.terms)]).toEqual(['sale', 'cash']);
    const plan = installments(3_000_000, 100_000).terms;
    expect([dealOf(plan), paymentOf(plan)]).toEqual(['sale', 'installments']);
    const rent = { kind: 'rent', period: 'yearly' } as const;
    expect([dealOf(rent), paymentOf(rent)]).toEqual(['rent', undefined]);
  });
});

describe('presentPrice', () => {
  it('works out the saving when ours is lower', () => {
    const price = presentPrice(cash);
    expect(price).toEqual({
      ours: { amount: 22_800_000, currency: 'USD' },
      discount: {
        official: { amount: 24_000_000, currency: 'USD' },
        savings: { amount: 1_200_000, currency: 'USD' },
      },
      terms: { kind: 'cash' },
    });
    expect(publicPriceSchema.safeParse(price).success).toBe(true);
  });

  it('shows one price when there is no saving', () => {
    expect(presentPrice({ ...cash, ours: cash.official }).discount).toBeUndefined();
  });

  it('puts the currency on every installment amount', () => {
    const price = presentPrice({ ...installments(3_000_000, 100_000), currency: 'IQD' });
    expect(price.terms).toEqual({
      kind: 'installments',
      down: { amount: 3_000_000, currency: 'IQD' },
      monthly: { amount: 100_000, currency: 'IQD' },
      months: 60,
    });
  });

  it('keeps the rent period and deposit', () => {
    const price = presentPrice({
      currency: 'USD',
      official: 160_000,
      ours: 150_000,
      terms: { kind: 'rent', period: 'monthly', deposit: 150_000 },
    });
    expect(price.terms).toEqual({
      kind: 'rent',
      period: 'monthly',
      deposit: { amount: 150_000, currency: 'USD' },
    });
  });
});
