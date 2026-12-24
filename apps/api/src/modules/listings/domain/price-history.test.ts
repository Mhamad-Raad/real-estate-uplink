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
const rent = (period: 'monthly' | 'yearly', deposit?: number): ListingPrice => ({
  currency: 'USD',
  official: 100_000,
  ours: 90_000,
  terms: { kind: 'rent', period, deposit },
});

describe('price history', () => {
  it('starts a new house with every value it has', () => {
    expect(priceChanges(null, cashPrice)).toEqual([
      { field: 'official', oldValue: null, newValue: 15_000_000, currency: 'USD' },
      { field: 'ours', oldValue: null, newValue: 14_500_000, currency: 'USD' },
    ]);
  });

  it('keeps only the values that changed', () => {
    expect(priceChanges(cashPrice, { ...cashPrice, ours: 14_000_000 })).toEqual([
      { field: 'ours', oldValue: 14_500_000, newValue: 14_000_000, currency: 'USD' },
    ]);
  });

  it('keeps nothing when nothing changed', () => {
    expect(priceChanges(cashPrice, { ...cashPrice })).toEqual([]);
    expect(priceChanges(installments, { ...installments, terms: { ...plan } })).toEqual([]);
    expect(priceChanges(rent('monthly'), rent('monthly'))).toEqual([]);
  });

  it('keeps a change of plan months', () => {
    const longer: ListingPrice = { ...cashPrice, terms: { ...plan, months: 150 } };
    expect(priceChanges(installments, longer)).toEqual([
      { field: 'months', oldValue: 120, newValue: 150, currency: 'USD' },
    ]);
  });

  it('starts and ends plan values when the terms change', () => {
    expect(priceChanges(cashPrice, installments)).toEqual([
      { field: 'downPayment', oldValue: null, newValue: 3_000_000, currency: 'USD' },
      { field: 'monthlyPayment', oldValue: null, newValue: 100_000, currency: 'USD' },
      { field: 'months', oldValue: null, newValue: 120, currency: 'USD' },
    ]);
    expect(priceChanges(installments, cashPrice)).toEqual([
      { field: 'downPayment', oldValue: 3_000_000, newValue: null, currency: 'USD' },
      { field: 'monthlyPayment', oldValue: 100_000, newValue: null, currency: 'USD' },
      { field: 'months', oldValue: 120, newValue: null, currency: 'USD' },
    ]);
  });

  it('keeps a rent deposit', () => {
    expect(priceChanges(rent('monthly'), rent('monthly', 200_000))).toEqual([
      { field: 'deposit', oldValue: null, newValue: 200_000, currency: 'USD' },
    ]);
  });

  it('ends the old amounts and starts new ones when the rent period changes', () => {
    expect(priceChanges(rent('monthly', 200_000), rent('yearly', 200_000))).toEqual([
      { field: 'official', oldValue: 100_000, newValue: null, currency: 'USD' },
      { field: 'ours', oldValue: 90_000, newValue: null, currency: 'USD' },
      { field: 'deposit', oldValue: 200_000, newValue: null, currency: 'USD' },
      { field: 'official', oldValue: null, newValue: 100_000, currency: 'USD' },
      { field: 'ours', oldValue: null, newValue: 90_000, currency: 'USD' },
      { field: 'deposit', oldValue: null, newValue: 200_000, currency: 'USD' },
    ]);
  });

  it('ends the sale amounts and starts the rent ones when the deal changes', () => {
    const sale: ListingPrice = { ...rent('monthly'), terms: { kind: 'cash' } };
    expect(priceChanges(sale, rent('monthly'))).toEqual([
      { field: 'official', oldValue: 100_000, newValue: null, currency: 'USD' },
      { field: 'ours', oldValue: 90_000, newValue: null, currency: 'USD' },
      { field: 'official', oldValue: null, newValue: 100_000, currency: 'USD' },
      { field: 'ours', oldValue: null, newValue: 90_000, currency: 'USD' },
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
