/*
 * The words a listing is described with. The domain imports no package, so these are written out
 * here; `vocabulary.test.ts` fails when they drift from the shared contracts.
 */

export const PROPERTY_TYPES = ['house', 'apartment', 'farm'] as const;
export const CURRENCIES = ['USD', 'IQD'] as const;
export const RENT_PERIODS = ['monthly', 'yearly'] as const;
export const LOCATION_PRECISIONS = ['exact', 'approximate'] as const;
export const DEED_TYPES = ['title_deed', 'agricultural', 'leasehold', 'other'] as const;
export const LISTING_STATUSES = [
  'draft',
  'in_review',
  'rejected',
  'published',
  'reserved',
  'sold',
  'rented',
  'archived',
] as const;
/** What customers may see: on the market, held for someone, or just sold or rented. */
export const PUBLIC_LISTING_STATUSES = [
  'published',
  'reserved',
  'sold',
  'rented',
] as const satisfies readonly ListingStatus[];
export const FEATURE_CODES = [
  'parking',
  'garden',
  'balcony',
  'elevator',
  'generator',
  'solar_power',
  'water_tank',
  'central_heating',
  'air_conditioning',
  'security',
  'pool',
  'storage',
  'maid_room',
  'well',
  'fruit_trees',
  'mountain_view',
] as const;

export type PropertyType = (typeof PROPERTY_TYPES)[number];
export type Currency = (typeof CURRENCIES)[number];
export type RentPeriod = (typeof RENT_PERIODS)[number];
export type LocationPrecision = (typeof LOCATION_PRECISIONS)[number];
export type DeedType = (typeof DEED_TYPES)[number];
export type ListingStatus = (typeof LISTING_STATUSES)[number];
export type PublicListingStatus = (typeof PUBLIC_LISTING_STATUSES)[number];
export type FeatureCode = (typeof FEATURE_CODES)[number];
export type Deal = 'sale' | 'rent';

/** Text in the three languages; Kurdish is always there. */
export type I18nText = {
  readonly ckb: string;
  readonly ar?: string | undefined;
  readonly en?: string | undefined;
};

export type GeoPoint = { readonly lat: number; readonly lng: number };
