import { describe, expect, it } from 'vitest';
import { cashPrice } from '../../../../tests/support/listing-fixtures.ts';
import type { ListingPrice } from './listing-price.ts';
import { priceChanges, type PriceBasis, type PriceField } from './price-history.ts';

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

const SALE_USD: PriceBasis = { currency: 'USD', deal: 'sale', rentPeriod: null };
const SALE_IQD: PriceBasis = { currency: 'IQD', deal: 'sale', rentPeriod: null };
const MONTHLY_USD: PriceBasis = { currency: 'USD', deal: 'rent', rentPeriod: 'monthly' };
const YEARLY_USD: PriceBasis = { currency: 'USD', deal: 'rent', rentPeriod: 'yearly' };

const row = (
  field: PriceField,
  oldValue: number | null,
  newValue: number | null,
  basis = SALE_USD,
) => ({ ...basis, field, oldValue, newValue });

describe('price history', () => {
  it('starts a new house with every value it has', () => {
    expect(priceChanges(null, cashPrice)).toEqual([
      row('official', null, 15_000_000),
      row('ours', null, 14_500_000),
    ]);
  });

  it('keeps only the values that changed', () => {
    expect(priceChanges(cashPrice, { ...cashPrice, ours: 14_000_000 })).toEqual([
      row('ours', 14_500_000, 14_000_000),
    ]);
  });

  it('keeps nothing when nothing changed', () => {
    expect(priceChanges(cashPrice, { ...cashPrice })).toEqual([]);
    expect(priceChanges(installments, { ...installments, terms: { ...plan } })).toEqual([]);
    expect(priceChanges(rent('monthly'), rent('monthly'))).toEqual([]);
  });

  it('keeps a change of plan months', () => {
    const longer: ListingPrice = { ...cashPrice, terms: { ...plan, months: 150 } };
    expect(priceChanges(installments, longer)).toEqual([row('months', 120, 150)]);
  });

  it('starts and ends plan values when the terms change', () => {
    expect(priceChanges(cashPrice, installments)).toEqual([
      row('downPayment', null, 3_000_000),
      row('monthlyPayment', null, 100_000),
      row('months', null, 120),
    ]);
    expect(priceChanges(installments, cashPrice)).toEqual([
      row('downPayment', 3_000_000, null),
      row('monthlyPayment', 100_000, null),
      row('months', 120, null),
    ]);
  });

  it('keeps a rent deposit', () => {
    expect(priceChanges(rent('monthly'), rent('monthly', 200_000))).toEqual([
      row('deposit', null, 200_000, MONTHLY_USD),
    ]);
  });

  it('ends the old amounts and starts new ones when the rent period changes', () => {
    expect(priceChanges(rent('monthly', 200_000), rent('yearly', 200_000))).toEqual([
      row('official', 100_000, null, MONTHLY_USD),
      row('ours', 90_000, null, MONTHLY_USD),
      row('deposit', 200_000, null, MONTHLY_USD),
      row('official', null, 100_000, YEARLY_USD),
      row('ours', null, 90_000, YEARLY_USD),
      row('deposit', null, 200_000, YEARLY_USD),
    ]);
  });

  it('ends the sale amounts and starts the rent ones when the deal changes', () => {
    const sale: ListingPrice = { ...rent('monthly'), terms: { kind: 'cash' } };
    expect(priceChanges(sale, rent('monthly'))).toEqual([
      row('official', 100_000, null),
      row('ours', 90_000, null),
      row('official', null, 100_000, MONTHLY_USD),
      row('ours', null, 90_000, MONTHLY_USD),
    ]);
  });

  it('keeps the deal and rent period of each row', () => {
    expect(priceChanges(null, rent('yearly'))).toEqual([
      row('official', null, 100_000, YEARLY_USD),
      row('ours', null, 90_000, YEARLY_USD),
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
      row('official', 15_000_000, null),
      row('ours', 14_500_000, null),
      row('official', null, 220_000_000, SALE_IQD),
      row('ours', null, 210_000_000, SALE_IQD),
    ]);
  });
});
