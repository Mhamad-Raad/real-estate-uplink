import type { ListingFilters } from '@uplink/contracts';
import type { Clock } from '../../../shared/kernel/clock.ts';
import { NotFoundError } from '../../../shared/kernel/errors.ts';
import { isFeaturedAt } from '../domain/listing.ts';
import type { ExchangeRate } from './ports.ts';
import type {
  InstallmentLimits,
  PublicHouse,
  PublicHouseFilter,
  PublicHousePin,
  PublicHouseSearch,
  PublicHouseSummary,
  PublicPosition,
  PublicSlice,
} from './public-read-ports.ts';
import { searchWordsOf } from './search-words.ts';

/** The most pins one map answer holds; the app also counts the matches by them. */
export const MAX_MAP_PINS = 2_000;
export const MAX_SIMILAR_HOUSES = 6;
/** A house of another type is as far away as one of the same type at twice the difference. */
const OTHER_TYPE_WEIGHT = 2;

export type PublicReadDependencies = {
  readonly houses: PublicHouseSearch;
  readonly exchangeRate: ExchangeRate;
  readonly clock: Clock;
};

type Featured = { readonly isFeatured: boolean };
export type PublicHouseCard = PublicHouseSummary & Featured;
export type PublicHousePageView = PublicHouse & Featured;

export type PublicHouseCards = {
  readonly items: readonly PublicHouseCard[];
  readonly next: PublicPosition | null;
};

const withFeatured =
  (now: Date) =>
  <House extends { readonly featuredUntil: Date | null }>(house: House): House & Featured => ({
    ...house,
    isFeatured: isFeaturedAt(house.featuredUntil, now),
  });

/** The exchange rate is read only for a search that compares payments with it. */
const installmentLimitsOf = async (
  { exchangeRate }: PublicReadDependencies,
  { downPaymentMaxUsdCents, monthlyMaxUsdCents }: ListingFilters,
): Promise<InstallmentLimits | null> =>
  downPaymentMaxUsdCents === undefined && monthlyMaxUsdCents === undefined
    ? null
    : { downPaymentMaxUsdCents, monthlyMaxUsdCents, usdToIqd: await exchangeRate.usdToIqd() };

const filterOf = async (
  deps: PublicReadDependencies,
  filters: ListingFilters,
): Promise<PublicHouseFilter> => ({
  ...filters,
  words: searchWordsOf(filters.q),
  installments: await installmentLimitsOf(deps, filters),
});

/** Search results in one city, a page at a time. */
export const createSearchPublicListings =
  (deps: PublicReadDependencies) =>
  async (filters: ListingFilters, slice: PublicSlice): Promise<PublicHouseCards> => {
    const page = await deps.houses.list(await filterOf(deps, filters), filters.sort, slice);
    return { items: page.items.map(withFeatured(deps.clock.now())), next: page.next };
  };

/** The same matches as compact pins, the first ones in the sort when there are too many. */
export const createListMapPins =
  (deps: PublicReadDependencies) =>
  async (filters: ListingFilters): Promise<readonly PublicHousePin[]> =>
    deps.houses.pins(await filterOf(deps, filters), filters.sort, MAX_MAP_PINS);

/** One answer for a code that was never used, a draft and an archived house. */
export const createGetPublicListing =
  (deps: PublicReadDependencies) =>
  async (code: string): Promise<PublicHousePageView> => {
    const house = await deps.houses.findByCode(code);
    if (house === null) throw new NotFoundError('listing');
    return withFeatured(deps.clock.now())(house);
  };

export const createListSimilarListings =
  (deps: PublicReadDependencies) =>
  async (code: string): Promise<readonly PublicHouseCard[]> => {
    const subject = await deps.houses.findSubject(code);
    if (subject === null) throw new NotFoundError('listing');
    const options = { otherTypeWeight: OTHER_TYPE_WEIGHT, limit: MAX_SIMILAR_HOUSES };
    const similar = await deps.houses.similar(subject, options);
    return similar.map(withFeatured(deps.clock.now()));
  };
