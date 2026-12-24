import {
  areaKindSchema,
  currencySchema,
  deedTypeSchema,
  FACT_LIMITS as CONTRACT_FACT_LIMITS,
  factProblems as contractFactProblems,
  featureCodeSchema,
  listingCodeSchema,
  listingStatusSchema,
  locationPrecisionSchema,
  MAX_AMOUNT as CONTRACT_MAX_AMOUNT,
  MAX_FEATURED_RANK as CONTRACT_MAX_FEATURED_RANK,
  MAX_INSTALLMENT_MONTHS as CONTRACT_MAX_MONTHS,
  MIN_PHOTOS_TO_PUBLISH as CONTRACT_MIN_PHOTOS,
  nextListingStatuses,
  priceProblems as contractPriceProblems,
  propertyTypeSchema,
  rentPeriodSchema,
  toUsdCents as contractToUsdCents,
  UNITS_PER_WHOLE as CONTRACT_UNITS,
} from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import { cashPrice, savedListing } from '../../../../tests/support/listing-fixtures.ts';
import { MAX_FEATURED_RANK } from './listing.ts';
import { isListingCode, listingCodeOf } from './listing-code.ts';
import { FACT_LIMITS, factProblems, type Facts } from './listing-facts.ts';
import type { AreaKind } from './listing-place.ts';
import { MAX_INSTALLMENT_MONTHS, priceProblems, type ListingPrice } from './listing-price.ts';
import { MIN_PHOTOS_TO_PUBLISH, nextStatuses } from './listing-status.ts';
import { MAX_AMOUNT, toUsdCents, UNITS_PER_WHOLE } from './money.ts';
import {
  CURRENCIES,
  DEED_TYPES,
  FEATURE_CODES,
  LISTING_STATUSES,
  LOCATION_PRECISIONS,
  PROPERTY_TYPES,
  RENT_PERIODS,
} from './vocabulary.ts';

// The domain writes these out because it imports no package; the dashboard forms check the same
// rules from the contracts. These tests keep both in step.

describe('the listing vocabulary', () => {
  it('has the contracts enums', () => {
    expect(PROPERTY_TYPES).toEqual(propertyTypeSchema.options);
    expect(CURRENCIES).toEqual(currencySchema.options);
    expect(RENT_PERIODS).toEqual(rentPeriodSchema.options);
    expect(LOCATION_PRECISIONS).toEqual(locationPrecisionSchema.options);
    expect(DEED_TYPES).toEqual(deedTypeSchema.options);
    expect(LISTING_STATUSES).toEqual(listingStatusSchema.options);
    expect(FEATURE_CODES).toEqual(featureCodeSchema.options);
    const kinds: readonly AreaKind[] = areaKindSchema.options;
    expect(kinds).toEqual(['governorate', 'city', 'neighborhood']);
  });

  it('has the contracts limits', () => {
    expect(MAX_AMOUNT).toBe(CONTRACT_MAX_AMOUNT);
    expect(UNITS_PER_WHOLE).toEqual(CONTRACT_UNITS);
    expect(MAX_INSTALLMENT_MONTHS).toBe(CONTRACT_MAX_MONTHS);
    expect(MIN_PHOTOS_TO_PUBLISH).toBe(CONTRACT_MIN_PHOTOS);
    expect(MAX_FEATURED_RANK).toBe(CONTRACT_MAX_FEATURED_RANK);
    expect(FACT_LIMITS.rooms).toBe(CONTRACT_FACT_LIMITS.rooms);
    expect(FACT_LIMITS.areaM2.max).toBe(CONTRACT_FACT_LIMITS.sizeM2);
    expect(FACT_LIMITS.floors).toBe(CONTRACT_FACT_LIMITS.floors);
    expect(FACT_LIMITS.floorNumber).toEqual(CONTRACT_FACT_LIMITS.floorNumber);
    expect(FACT_LIMITS.yearBuilt).toEqual(CONTRACT_FACT_LIMITS.yearBuilt);
  });

  it('writes codes the contracts accept', () => {
    for (const code of [
      'UPL-0001',
      'UPL-123456',
      'UPL-123',
      'UPL-1234567',
      'upl-0001',
      'UPL0001',
    ]) {
      expect(isListingCode(code)).toBe(listingCodeSchema.safeParse(code).success);
    }
    for (const n of [1, 123, 9_999, 10_000, 999_999]) {
      expect(listingCodeSchema.safeParse(listingCodeOf(n)).success).toBe(true);
    }
  });

  it('converts to US cents as the contracts do', () => {
    for (const amount of [0, 1, 1_499, 1_500, 225_000_000]) {
      const money = { amount, currency: 'IQD' as const };
      expect(toUsdCents(money, 1_310)).toBe(contractToUsdCents(money, 1_310));
    }
  });
});

describe('the status machine', () => {
  it.each(LISTING_STATUSES)('offers the same next steps from %s as the dashboard', (status) => {
    for (const terms of [{ kind: 'cash' }, { kind: 'rent', period: 'monthly' }] as const) {
      const listing = savedListing({ status, price: { ...cashPrice, terms } });
      expect(nextStatuses(listing)).toEqual(nextListingStatuses({ ...listing, status }));
    }
  });
});

const installments = (downPayment: number, monthlyPayment: number, months: number) => ({
  kind: 'installments' as const,
  downPayment,
  monthlyPayment,
  months,
});

const PRICES: readonly ListingPrice[] = [
  cashPrice,
  { ...cashPrice, ours: cashPrice.official },
  { ...cashPrice, ours: cashPrice.official + 1 },
  { ...cashPrice, terms: installments(1_000_000, 100_000, 150) },
  { ...cashPrice, terms: installments(cashPrice.ours, 100_000, 150) },
  { ...cashPrice, terms: installments(1_000_000, 10_000, 12) },
  { ...cashPrice, ours: 20_000_000, terms: installments(20_000_000, 1, 1) },
  { currency: 'IQD', official: 900_000, ours: 850_000, terms: { kind: 'rent', period: 'yearly' } },
];

describe('the price rules', () => {
  it.each(PRICES)('find what the dashboard form finds in %o', (price) => {
    const contract = contractPriceProblems(price).map(({ code }) => code);
    expect(priceProblems(price)).toEqual(contract);
  });
});

const FACTS: readonly Facts[] = [
  { bedrooms: 2, bathrooms: 1, sizeM2: 100, floorNumber: 3, furnished: false },
  { bedrooms: 2, bathrooms: 1, sizeM2: 100, landM2: 200, furnished: true },
  { sizeM2: 100, landM2: 5_000, furnished: false },
];

describe('the fact rules', () => {
  it.each(FACTS)('find what the dashboard form finds in %o', (facts) => {
    for (const type of PROPERTY_TYPES) {
      const contract = contractFactProblems(type, facts).map(({ code }) => code);
      expect(factProblems(type, facts)).toEqual(contract);
    }
  });
});
