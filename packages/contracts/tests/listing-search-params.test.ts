import { describe, expect, it } from 'vitest';
import {
  featureCodeSchema,
  type ListingFiltersInput,
  listingFiltersOf,
  listingFiltersSchema,
  listingSearchParams,
  listingSearchParamsSchema,
  listingSearchRequestOf,
  mapPinSearchParamsSchema,
  MAX_FILTER_AREAS,
  propertyTypeSchema,
} from '../src/index.ts';

const cityId = '00000000-0000-7000-a000-000000000002';
const areaId = '00000000-0000-7000-a000-000000000003';

const everything: ListingFiltersInput = {
  cityId,
  bbox: { west: 45.3, south: 35.5, east: 45.5, north: 35.6 },
  deal: 'sale',
  payment: 'installments',
  propertyTypes: [...propertyTypeSchema.options],
  areaIds: [cityId, areaId],
  priceUsdCents: { min: 0, max: 20_000_000 },
  downPaymentMaxUsdCents: 5_000_000,
  monthlyMaxUsdCents: 100_000,
  bedroomsMin: 2,
  bathroomsMin: 1,
  sizeM2: { min: 100 },
  furnished: false,
  features: [...featureCodeSchema.options],
  hasTour: true,
  q: 'شەقامی سالم, 60m',
  sort: 'price_asc',
};

const parses = (params: Record<string, string>) =>
  listingSearchParamsSchema.safeParse(params).success;

describe('house search params', () => {
  it.each<[string, ListingFiltersInput]>([
    ['every filter', everything],
    ['only the city', { cityId }],
    ['a rent period', { cityId, deal: 'rent', rentPeriod: 'yearly', furnished: true }],
    ['the most areas', { cityId, areaIds: Array.from({ length: MAX_FILTER_AREAS }, () => areaId) }],
    ['a tiny edge', { cityId, bbox: { west: 1e-7, south: -1, east: 2, north: 3 } }],
  ])('carry %s through a URL unchanged', (_, filters) => {
    const url = new URLSearchParams(listingSearchParams(filters, { limit: 5, cursor: 'abc' }));
    const params = listingSearchParamsSchema.parse(Object.fromEntries(url));
    expect(listingSearchRequestOf(params)).toEqual({
      filters: listingFiltersSchema.parse(filters),
      page: { limit: 5, cursor: 'abc' },
    });
  });

  it('give the pins the same filters, without a page', () => {
    const params = mapPinSearchParamsSchema.parse(listingSearchParams(everything));
    expect(listingFiltersOf(params)).toEqual(listingFiltersSchema.parse(everything));
  });

  it('ignore a parameter they do not know', () => {
    expect(parses({ cityId, fromANewerApp: '1' })).toBe(true);
  });

  it.each<[string, Record<string, string>]>([
    ['no city', {}],
    ['an empty number', { cityId, priceMax: '' }],
    ['a broken number', { cityId, priceMax: '1.5' }],
    ['a price range that runs backwards', { cityId, priceMin: '2', priceMax: '1' }],
    ['an unknown type', { cityId, propertyTypes: 'house,castle' }],
    ['an empty list', { cityId, features: '' }],
    ['an area that is no id', { cityId, areaIds: 'here' }],
    ['a payment plan for a rental', { cityId, deal: 'rent', payment: 'cash' }],
    ['a box with three edges', { cityId, bbox: '1,2,3' }],
    ['a box with an empty edge', { cityId, bbox: '1,,3,4' }],
    ['a box that is not numbers', { cityId, bbox: 'a,b,c,d' }],
    ['a box that is inside out', { cityId, bbox: '3,2,1,4' }],
    ['a box edge in hex', { cityId, bbox: '0x2d,35,46,36' }],
    ['a box with spaces', { cityId, bbox: '45, 35, 46, 36' }],
    ['a limit in hex', { cityId, limit: '0x10' }],
    ['an empty limit', { cityId, limit: '' }],
    ['an endless box edge', { cityId, bbox: '1,2,Infinity,4' }],
    ['too large a page', { cityId, limit: '51' }],
  ])('refuse %s', (_, params) => {
    expect(parses(params)).toBe(false);
  });
});
