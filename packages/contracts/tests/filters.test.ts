import { describe, expect, it } from 'vitest';
import {
  filterListings,
  filterProblems,
  isInBbox,
  listingFiltersSchema,
  type ListingFiltersInput,
  publicLocation,
  type StaffListing,
} from '../src/index.ts';
import { createSamples, sampleAreaId, SAMPLE_EPOCH } from '../src/samples/index.ts';

const samples = createSamples();
const slemani = sampleAreaId('slemani');
const erbil = sampleAreaId('erbil');
const toured = new Set(samples.tours.map(({ id }) => id));
const context = {
  areas: new Map(samples.areas.map((area) => [area.id, area])),
  usdToIqd: samples.settings.usdToIqd,
  hasTour: (listing: StaffListing) => listing.tourId !== null && toured.has(listing.tourId),
  hotScores: samples.hotScores,
  normalizeText: (text: string) => text.toLowerCase(),
};

const search = (filters: ListingFiltersInput) =>
  filterListings(samples.listings, listingFiltersSchema.parse(filters), context).map(
    ({ code }) => code,
  );

describe('filter rules', () => {
  it('fills in the sort', () => {
    expect(listingFiltersSchema.parse({ cityId: slemani }).sort).toBe('newest');
  });

  it('needs a city', () => {
    expect(listingFiltersSchema.safeParse({}).success).toBe(false);
  });

  it('keeps payment for sales, installment amounts for installments, periods for rent', () => {
    expect(
      filterProblems({ deal: 'sale', payment: 'installments', monthlyMaxUsdCents: 100 }),
    ).toEqual([]);
    expect(filterProblems({ deal: 'rent', rentPeriod: 'monthly' })).toEqual([]);
    expect(filterProblems({ deal: 'rent', payment: 'cash' }).map(({ path }) => path)).toEqual([
      ['payment'],
    ]);
    expect(
      filterProblems({ deal: 'sale', payment: 'cash', downPaymentMaxUsdCents: 1 }).map(
        ({ path }) => path,
      ),
    ).toEqual([['downPaymentMaxUsdCents']]);
    expect(filterProblems({ deal: 'sale', rentPeriod: 'yearly' }).map(({ path }) => path)).toEqual([
      ['rentPeriod'],
    ]);
  });

  it('refuses a range that runs backwards', () => {
    const filters = { cityId: slemani, priceUsdCents: { min: 2, max: 1 } };
    expect(listingFiltersSchema.safeParse(filters).success).toBe(false);
  });

  it('refuses a box with its edges swapped', () => {
    const bbox = { west: 45.5, south: 35.5, east: 45.4, north: 35.6 };
    expect(listingFiltersSchema.safeParse({ cityId: slemani, bbox }).success).toBe(false);
  });
});

describe('filterListings', () => {
  it('shows one city at a time, and only houses customers may see', () => {
    const codes = search({ cityId: slemani });
    expect(codes).not.toContain('UPL-0010');
    expect(codes).not.toContain('UPL-0011');
    expect(codes).toContain('UPL-0008');
    expect(search({ cityId: erbil })).not.toContain('UPL-0019');
  });

  it('sorts newest first by default', () => {
    expect(search({ cityId: slemani }).slice(0, 2)).toEqual(['UPL-0009', 'UPL-0001']);
  });

  it('filters by deal, payment and rent period', () => {
    expect(search({ cityId: slemani, deal: 'rent' }).sort()).toEqual(['UPL-0003', 'UPL-0006']);
    expect(search({ cityId: slemani, deal: 'rent', rentPeriod: 'yearly' })).toEqual(['UPL-0006']);
    expect(search({ cityId: slemani, deal: 'sale', payment: 'installments' }).sort()).toEqual([
      'UPL-0002',
      'UPL-0007',
    ]);
  });

  it('compares prices across currencies in US cents', () => {
    // UPL-0004 is 430,000,000 dinars: about $286,667 at 1,500 a dollar.
    const codes = search({ cityId: slemani, priceUsdCents: { min: 25_000_000, max: 30_000_000 } });
    expect(codes).toEqual(['UPL-0004']);
  });

  it('filters installment plans by the most a customer can pay', () => {
    const plan = { cityId: slemani, deal: 'sale', payment: 'installments' } as const;
    expect(search({ ...plan, monthlyMaxUsdCents: 100_000 })).toEqual(['UPL-0002']);
    expect(search({ ...plan, downPaymentMaxUsdCents: 3_000_000 })).toEqual(['UPL-0002']);
  });

  it('filters by type, rooms, size, furniture, features and tour', () => {
    expect(search({ cityId: slemani, propertyTypes: ['farm'] })).toEqual(['UPL-0005']);
    expect(search({ cityId: slemani, bedroomsMin: 5 })).toEqual(['UPL-0004']);
    expect(search({ cityId: slemani, sizeM2: { max: 120 } }).sort()).toEqual([
      'UPL-0005',
      'UPL-0006',
    ]);
    expect(search({ cityId: slemani, furnished: true })).toEqual(['UPL-0003']);
    expect(search({ cityId: slemani, features: ['garden', 'solar_power'] })).toEqual(['UPL-0004']);
    expect(search({ cityId: slemani, hasTour: true })).not.toContain('UPL-0003');
  });

  it('finds houses by title, area, other spellings and code', () => {
    expect(search({ cityId: slemani, q: 'Sarchinar' }).sort()).toEqual(['UPL-0001', 'UPL-0007']);
    expect(search({ cityId: slemani, q: 'upl-0004' })).toEqual(['UPL-0004']);
    expect(search({ cityId: erbil, q: 'pool villa' })).toEqual(['UPL-0011']);
  });

  it('sorts by price and by how hot a house is', () => {
    const cheapest = search({ cityId: erbil, sort: 'price_asc' })[0];
    const dearest = search({ cityId: erbil, sort: 'price_desc' })[0];
    expect([cheapest, dearest]).toEqual(['UPL-0016', 'UPL-0011']);
    expect(search({ cityId: slemani, sort: 'hot' }).slice(0, 2)).toEqual(['UPL-0002', 'UPL-0001']);
  });

  it('keeps to the map box', () => {
    const box = { west: 45.32, south: 35.52, east: 45.35, north: 35.55 };
    expect(search({ cityId: slemani, bbox: box })).toEqual(['UPL-0005']);
  });

  it('never finds a hidden house by its exact place', () => {
    const hidden = samples.listings.find(({ code }) => code === 'UPL-0005');
    if (hidden?.locationPrecision !== 'approximate') throw new Error('UPL-0005 hides its place.');
    const { lat, lng } = hidden.location;
    const shown = publicLocation(hidden).point;
    const tiny = 0.000_01;
    const aroundExact = {
      west: lng - tiny,
      south: lat - tiny,
      east: lng + tiny,
      north: lat + tiny,
    };
    expect(isInBbox(shown, aroundExact)).toBe(false);
    expect(search({ cityId: slemani, bbox: aroundExact })).toEqual([]);
    const aroundShown = {
      west: shown.lng - tiny,
      south: shown.lat - tiny,
      east: shown.lng + tiny,
      north: shown.lat + tiny,
    };
    expect(search({ cityId: slemani, bbox: aroundShown })).toEqual(['UPL-0005']);
  });

  it('counts dates from the samples epoch', () => {
    expect(samples.listings[0]?.publishedAt).toBe(
      new Date(SAMPLE_EPOCH.getTime() - 2 * 86_400_000).toISOString(),
    );
  });
});
