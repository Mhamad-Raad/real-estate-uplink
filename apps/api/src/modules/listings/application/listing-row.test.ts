import { approximatePoint } from '@uplink/contracts';
import { normalizeSearchText } from '@uplink/i18n';
import { describe, expect, it } from 'vitest';
import { savedListing } from '../../../../tests/support/listing-fixtures.ts';
import type { ListingPrice } from '../domain/listing-price.ts';
import { listingRowOf } from './listing-row.ts';

const installments: ListingPrice = {
  currency: 'USD',
  official: 20_000_000,
  ours: 19_000_000,
  terms: { kind: 'installments', downPayment: 4_000_000, monthlyPayment: 500_000, months: 30 },
};

const rent: ListingPrice = {
  currency: 'IQD',
  official: 1_000_000,
  ours: 900_000,
  terms: { kind: 'rent', period: 'monthly', deposit: 900_000 },
};

describe('listing row', () => {
  it('gives an approximate house the snapped point and never the exact one', () => {
    const listing = savedListing({ locationPrecision: 'approximate' });
    const { publicLocation } = listingRowOf(listing).derived;
    expect(publicLocation).toEqual(approximatePoint(listing.location));
    expect(publicLocation).not.toEqual(listing.location);
  });

  it('gives an exact house its own point', () => {
    const listing = savedListing({ locationPrecision: 'exact' });
    expect(listingRowOf(listing).derived.publicLocation).toEqual(listing.location);
  });

  it('finds a house by its titles in every language and its code, never by its address', () => {
    const listing = savedListing({
      title: { ckb: 'خانووی كوردی', ar: 'بيت كبير', en: 'Big House' },
      address: { ckb: 'شەقامی سالم', en: 'Salim Street' },
    });
    const { searchText } = listingRowOf(listing).derived;
    for (const words of ['خانووی كوردی', 'بيت كبير', 'Big House', 'UPL-0101']) {
      expect(searchText).toContain(normalizeSearchText(words));
    }
    expect(searchText).not.toContain(normalizeSearchText('سالم'));
    expect(searchText).not.toContain(normalizeSearchText('Salim'));
  });

  it.each([
    ['cash', savedListing(), 'sale', 'cash'],
    ['installments', savedListing({ price: installments }), 'sale', 'installments'],
    ['rent', savedListing({ price: rent }), 'rent', null],
  ] as const)('works out the deal and payment for %s', (_kind, listing, deal, payment) => {
    expect(listingRowOf(listing).derived).toMatchObject({ deal, payment });
  });

  it('keeps the house itself as it is', () => {
    const listing = savedListing();
    expect(listingRowOf(listing).listing).toBe(listing);
  });
});
