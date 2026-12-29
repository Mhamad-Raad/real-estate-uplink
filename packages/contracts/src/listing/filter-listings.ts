import { type Area, cityIdOf } from '../area.ts';
import { isInBbox } from '../shared/geo.ts';
import { toUsdCents } from '../shared/money.ts';
import type { I18nText } from '../shared/text.ts';
import type { ListingFilters, ListingSort, SavedFilter } from './filters.ts';
import type { StaffListing } from './listing-staff.ts';
import { publicLocation } from './present.ts';
import { dealOf, paymentOf } from './price.ts';
import { isPublicStatus } from './status.ts';

/** Areas with the other spellings staff entered, when there are any. */
type SearchArea = Area & { readonly aliases?: readonly string[] };

export type FilterContext = {
  readonly areas: ReadonlyMap<string, SearchArea>;
  readonly usdToIqd: number;
  /** Listings with a published tour. */
  readonly hasTour: (listing: StaffListing) => boolean;
  /** Higher is hotter; listings without a score count as 0. */
  readonly hotScores?: ReadonlyMap<string, number>;
  /** `normalizeSearchText` from `@uplink/i18n`, the one form for search text. */
  readonly normalizeText: (text: string) => string;
};

const texts = (text: I18nText | undefined) => (text ? [text.ckb, text.ar, text.en] : []);

/**
 * What a house's own `search_text` holds, before normalizing: its title in every language and its
 * code. Never the address, which could give a hidden house away; area names are found through the
 * areas' own search text.
 */
export const listingOwnSearchWords = (listing: {
  readonly title: I18nText;
  readonly code: string;
}): string =>
  [...texts(listing.title), listing.code].filter((text) => text !== undefined).join(' ');

/** Title, area and city names with their other spellings, and the code, before normalizing. */
export const listingSearchWords = (
  listing: StaffListing,
  areas: ReadonlyMap<string, SearchArea>,
): string => {
  const area = areas.get(listing.areaId);
  const cityId = cityIdOf(listing.areaId, areas);
  const city = cityId === undefined ? undefined : areas.get(cityId);
  const places = [area, city].flatMap((place) => [
    ...texts(place?.name),
    ...(place?.aliases ?? []),
  ]);
  return [listingOwnSearchWords(listing), ...places.filter((text) => text !== undefined)].join(' ');
};

type Range = { readonly min?: number | undefined; readonly max?: number | undefined };

const inRange = (value: number, range: Range | undefined) =>
  !range ||
  ((range.min === undefined || value >= range.min) &&
    (range.max === undefined || value <= range.max));

const matchesTerms = (listing: StaffListing, filters: SavedFilter, usdToIqd: number) => {
  const { terms, currency } = listing.price;
  const usd = (amount: number) => toUsdCents({ amount, currency }, usdToIqd);
  const period = terms.kind === 'rent' ? terms.period : undefined;
  if (filters.deal !== undefined && dealOf(terms) !== filters.deal) return false;
  if (filters.payment !== undefined && paymentOf(terms) !== filters.payment) return false;
  if (filters.rentPeriod !== undefined && period !== filters.rentPeriod) return false;
  if (terms.kind !== 'installments') return true;
  const { downPaymentMaxUsdCents: downMax, monthlyMaxUsdCents: monthlyMax } = filters;
  return (
    (downMax === undefined || usd(terms.downPayment) <= downMax) &&
    (monthlyMax === undefined || usd(terms.monthlyPayment) <= monthlyMax)
  );
};

const matchesFacts = (listing: StaffListing, filters: SavedFilter) => {
  const { facts, features, propertyType } = listing;
  return (
    (filters.propertyTypes?.includes(propertyType) ?? true) &&
    (filters.bedroomsMin === undefined || (facts.bedrooms ?? 0) >= filters.bedroomsMin) &&
    (filters.bathroomsMin === undefined || (facts.bathrooms ?? 0) >= filters.bathroomsMin) &&
    inRange(facts.sizeM2, filters.sizeM2) &&
    (filters.furnished === undefined || facts.furnished === filters.furnished) &&
    (filters.features?.every((feature) => features.includes(feature)) ?? true)
  );
};

const matchesText = (listing: StaffListing, q: string | undefined, context: FilterContext) => {
  if (q === undefined) return true;
  const words = context.normalizeText(q).split(' ').filter(Boolean);
  const text = context.normalizeText(listingSearchWords(listing, context.areas));
  return words.every((word) => text.includes(word));
};

/**
 * Whether a listing customers may see matches the filters. The map box uses the public point, never
 * the exact one: boxes that shrink step by step would otherwise find a hidden house.
 */
export const matchesFilters = (
  listing: StaffListing,
  filters: ListingFilters,
  context: FilterContext,
) =>
  isPublicStatus(listing.status) &&
  cityIdOf(listing.areaId, context.areas) === filters.cityId &&
  (filters.areaIds?.includes(listing.areaId) ?? true) &&
  (filters.bbox === undefined || isInBbox(publicLocation(listing).point, filters.bbox)) &&
  inRange(listing.priceUsdCents, filters.priceUsdCents) &&
  (filters.hasTour === undefined || context.hasTour(listing)) &&
  matchesTerms(listing, filters, context.usdToIqd) &&
  matchesFacts(listing, filters) &&
  matchesText(listing, filters.q, context);

type Compare = (a: StaffListing, b: StaffListing) => number;

const newestFirst: Compare = (a, b) =>
  (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '') || a.code.localeCompare(b.code);

const comparator = (sort: ListingSort, context: FilterContext): Compare => {
  switch (sort) {
    case 'newest':
      return newestFirst;
    case 'price_asc':
      return (a, b) => a.priceUsdCents - b.priceUsdCents || newestFirst(a, b);
    case 'price_desc':
      return (a, b) => b.priceUsdCents - a.priceUsdCents || newestFirst(a, b);
    case 'hot': {
      const score = (listing: StaffListing) => context.hotScores?.get(listing.id) ?? 0;
      return (a, b) => score(b) - score(a) || newestFirst(a, b);
    }
  }
};

/** The listings that match, in the order asked for. Ties go newest first, then by code. */
export const filterListings = (
  listings: readonly StaffListing[],
  filters: ListingFilters,
  context: FilterContext,
): StaffListing[] =>
  listings
    .filter((listing) => matchesFilters(listing, filters, context))
    .sort(comparator(filters.sort, context));
