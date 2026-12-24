import { describe, expect, it } from 'vitest';
import { cashPrice } from '../../../../tests/support/listing-fixtures.ts';
import type { ListingPrice } from './listing-price.ts';
import { priceChanges } from './price-history.ts';

const plan = {
  kind: 'installments',
  downPayment: 3_000_000,
  monthlyPayment: 100_000,
  months: 120,
} as const;
const installments: ListingPrice = { ...cashPrice, terms: plan };

describe('price history', () => {
  it('starts a new house with every amount it has', () => {
    expect(priceChanges(null, cashPrice)).toEqual([
      { field: 'official', oldValue: null, newValue: 15_000_000, currency: 'USD' },
      { field: 'ours', oldValue: null, newValue: 14_500_000, currency: 'USD' },
    ]);
  });

  it('keeps only the amounts that changed', () => {
    expect(priceChanges(cashPrice, { ...cashPrice, ours: 14_000_000 })).toEqual([
      { field: 'ours', oldValue: 14_500_000, newValue: 14_000_000, currency: 'USD' },
    ]);
  });

  it('keeps nothing when no amount changed', () => {
    expect(priceChanges(cashPrice, { ...cashPrice })).toEqual([]);
    const longer: ListingPrice = { ...cashPrice, terms: { ...plan, months: 150 } };
    expect(priceChanges(installments, longer)).toEqual([]);
  });

  it('starts and ends plan amounts when the terms change', () => {
    expect(priceChanges(cashPrice, installments)).toEqual([
      { field: 'downPayment', oldValue: null, newValue: 3_000_000, currency: 'USD' },
      { field: 'monthlyPayment', oldValue: null, newValue: 100_000, currency: 'USD' },
    ]);
    expect(priceChanges(installments, cashPrice)).toEqual([
      { field: 'downPayment', oldValue: 3_000_000, newValue: null, currency: 'USD' },
      { field: 'monthlyPayment', oldValue: 100_000, newValue: null, currency: 'USD' },
    ]);
  });

  it('keeps a rent deposit', () => {
    const rent: ListingPrice = {
      ...cashPrice,
      terms: { kind: 'rent', period: 'monthly', deposit: 200_000 },
    };
    expect(priceChanges(cashPrice, rent)).toEqual([
      { field: 'deposit', oldValue: null, newValue: 200_000, currency: 'USD' },
    ]);
  });

  it('never mixes two currencies in one row', () => {
    const dinars: ListingPrice = {
      currency: 'IQD',
      official: 220_000_000,
      ours: 210_000_000,
      terms: { kind: 'cash' },
    };
    expect(priceChanges(cashPrice, dinars)).toEqual([
      { field: 'official', oldValue: 15_000_000, newValue: null, currency: 'USD' },
      { field: 'ours', oldValue: 14_500_000, newValue: null, currency: 'USD' },
      { field: 'official', oldValue: null, newValue: 220_000_000, currency: 'IQD' },
      { field: 'ours', oldValue: null, newValue: 210_000_000, currency: 'IQD' },
    ]);
  });
});
