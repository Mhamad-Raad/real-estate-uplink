import {
  filterProblems,
  type Deal,
  type FeatureCode,
  type ListingFilters,
  type ListingFiltersInput,
  type Payment,
  type PropertyType,
  type RentPeriod,
} from '@uplink/contracts';
import { priceScale } from './scales';

/** Everything the customer picks. The city comes from Home. */
export type SearchFilters = Omit<ListingFilters, 'cityId'>;

export const EMPTY_FILTERS: SearchFilters = { sort: 'newest' };

type FilterKey = Exclude<keyof SearchFilters, 'sort'>;

const FILTER_KEYS = [
  'deal',
  'payment',
  'propertyTypes',
  'areaIds',
  'bbox',
  'priceUsdCents',
  'downPaymentMaxUsdCents',
  'monthlyMaxUsdCents',
  'rentPeriod',
  'bedroomsMin',
  'bathroomsMin',
  'sizeM2',
  'furnished',
  'features',
  'hasTour',
  'q',
] as const satisfies readonly FilterKey[];

const isFilterKey = (key: unknown): key is FilterKey =>
  FILTER_KEYS.some((filterKey) => filterKey === key);

/** Leaves out one filter. The API and the query keys treat an undefined filter as unset. */
export const without = (filters: SearchFilters, key: FilterKey): SearchFilters => ({
  ...filters,
  [key]: undefined,
});

/**
 * Drops filters that no longer go together (contracts' `filterProblems`), so changing the deal
 * quietly removes a payment plan or a rent period that belonged to the old one. Dropping one can
 * free others (installment limits once the plan is gone), so it repeats until nothing is left.
 */
export const withoutConflicts = (filters: SearchFilters): SearchFilters => {
  const keys = filterProblems(filters)
    .map(({ path }) => path[0])
    .filter(isFilterKey);
  return keys.length === 0 ? filters : withoutConflicts(keys.reduce(without, filters));
};

/** Sets one filter, or removes it when the value is undefined. */
export const setFilter = <Key extends FilterKey>(
  filters: SearchFilters,
  key: Key,
  value: SearchFilters[Key],
): SearchFilters => withoutConflicts({ ...filters, [key]: value });

/**
 * A sale price and a rent are on very different scales, so a price range survives a change of
 * deal or rent period only when it stays on the same track.
 */
const withPriceFor = (before: SearchFilters, after: SearchFilters) => {
  const scale = priceScale(after);
  return scale !== undefined && scale === priceScale(before)
    ? after
    : without(after, 'priceUsdCents');
};

export const setDeal = (filters: SearchFilters, deal: Deal | undefined) =>
  withPriceFor(filters, setFilter(filters, 'deal', deal));

export const setRentPeriod = (filters: SearchFilters, period: RentPeriod | undefined) =>
  withPriceFor(filters, setFilter(filters, 'rentPeriod', period));

/** A payment plan is only for sales, so picking one also picks buying. */
export const setPayment = (filters: SearchFilters, payment: Payment | undefined) =>
  payment === undefined
    ? setFilter(filters, 'payment', undefined)
    : setFilter(setDeal(filters, 'sale'), 'payment', payment);

/** Adds or removes one item. An empty list means "any", so it is left out. */
export const toggleIn = <Item>(
  list: readonly Item[] | undefined,
  item: Item,
): Item[] | undefined => {
  const current = list ?? [];
  const next = current.includes(item)
    ? current.filter((other) => other !== item)
    : [...current, item];
  return next.length === 0 ? undefined : next;
};

/** A filter a customer can see and remove on its own, as a chip above the results. */
export type ActiveFilter =
  | { readonly kind: 'q'; readonly text: string }
  | { readonly kind: 'deal'; readonly deal: Deal }
  | { readonly kind: 'payment'; readonly payment: Payment }
  | { readonly kind: 'rentPeriod' }
  | { readonly kind: 'type'; readonly type: PropertyType }
  | { readonly kind: 'area'; readonly id: string }
  | { readonly kind: 'mapArea' }
  | { readonly kind: 'price' }
  | { readonly kind: 'downPayment' }
  | { readonly kind: 'monthly' }
  | { readonly kind: 'bedrooms' }
  | { readonly kind: 'bathrooms' }
  | { readonly kind: 'size' }
  | { readonly kind: 'furnished' }
  | { readonly kind: 'feature'; readonly feature: FeatureCode }
  | { readonly kind: 'hasTour' };

export const activeFilters = (filters: SearchFilters): ActiveFilter[] => [
  ...(filters.q === undefined ? [] : [{ kind: 'q' as const, text: filters.q }]),
  ...(filters.deal === undefined ? [] : [{ kind: 'deal' as const, deal: filters.deal }]),
  ...(filters.payment === undefined
    ? []
    : [{ kind: 'payment' as const, payment: filters.payment }]),
  ...(filters.rentPeriod === undefined ? [] : [{ kind: 'rentPeriod' as const }]),
  ...(filters.propertyTypes ?? []).map((type) => ({ kind: 'type' as const, type })),
  ...(filters.areaIds ?? []).map((id) => ({ kind: 'area' as const, id })),
  ...(filters.bbox === undefined ? [] : [{ kind: 'mapArea' as const }]),
  ...(filters.priceUsdCents === undefined ? [] : [{ kind: 'price' as const }]),
  ...(filters.downPaymentMaxUsdCents === undefined ? [] : [{ kind: 'downPayment' as const }]),
  ...(filters.monthlyMaxUsdCents === undefined ? [] : [{ kind: 'monthly' as const }]),
  ...(filters.bedroomsMin === undefined ? [] : [{ kind: 'bedrooms' as const }]),
  ...(filters.bathroomsMin === undefined ? [] : [{ kind: 'bathrooms' as const }]),
  ...(filters.sizeM2 === undefined ? [] : [{ kind: 'size' as const }]),
  ...(filters.furnished === undefined ? [] : [{ kind: 'furnished' as const }]),
  ...(filters.features ?? []).map((feature) => ({ kind: 'feature' as const, feature })),
  ...(filters.hasTour === undefined ? [] : [{ kind: 'hasTour' as const }]),
];

export const activeFilterKey = (filter: ActiveFilter): string => {
  switch (filter.kind) {
    case 'type':
      return `type-${filter.type}`;
    case 'area':
      return `area-${filter.id}`;
    case 'feature':
      return `feature-${filter.feature}`;
    case 'q':
    case 'deal':
    case 'payment':
    case 'rentPeriod':
    case 'mapArea':
    case 'price':
    case 'downPayment':
    case 'monthly':
    case 'bedrooms':
    case 'bathrooms':
    case 'size':
    case 'furnished':
    case 'hasTour':
      return filter.kind;
  }
};

export const removeActive = (filters: SearchFilters, filter: ActiveFilter): SearchFilters => {
  switch (filter.kind) {
    case 'q':
      return setFilter(filters, 'q', undefined);
    case 'deal':
      return setDeal(filters, undefined);
    case 'payment':
      return setPayment(filters, undefined);
    case 'rentPeriod':
      return setRentPeriod(filters, undefined);
    case 'type':
      return setFilter(filters, 'propertyTypes', toggleIn(filters.propertyTypes, filter.type));
    case 'area':
      return setFilter(filters, 'areaIds', toggleIn(filters.areaIds, filter.id));
    case 'mapArea':
      return setFilter(filters, 'bbox', undefined);
    case 'price':
      return setFilter(filters, 'priceUsdCents', undefined);
    case 'downPayment':
      return setFilter(filters, 'downPaymentMaxUsdCents', undefined);
    case 'monthly':
      return setFilter(filters, 'monthlyMaxUsdCents', undefined);
    case 'bedrooms':
      return setFilter(filters, 'bedroomsMin', undefined);
    case 'bathrooms':
      return setFilter(filters, 'bathroomsMin', undefined);
    case 'size':
      return setFilter(filters, 'sizeM2', undefined);
    case 'furnished':
      return setFilter(filters, 'furnished', undefined);
    case 'feature':
      return setFilter(filters, 'features', toggleIn(filters.features, filter.feature));
    case 'hasTour':
      return setFilter(filters, 'hasTour', undefined);
  }
};

/** Keeps the sort: clearing filters is not a request to reorder. */
export const clearFilters = ({ sort }: SearchFilters): SearchFilters => ({ sort });

const SPACES = /\s+/g;
/** Control and direction characters the API refuses in a line of text (contracts `lineSchema`). */
const UNSAFE = /[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/gu;

/** Search text as it is kept and sent: one space between words, nothing the API refuses. */
export const tidySearchText = (text: string | undefined): string | undefined => {
  const tidy = text?.replace(UNSAFE, ' ').replace(SPACES, ' ').trim();
  return tidy === '' ? undefined : tidy;
};

/** The sheet keeps the text as typed; this is what it commits. */
export const committed = (filters: SearchFilters): SearchFilters =>
  setFilter(filters, 'q', tidySearchText(filters.q));

/**
 * What the API is asked for. The API normalizes Kurdish and Arabic letter variants with the one
 * function in `@uplink/i18n`.
 */
export const toQuery = (cityId: string, filters: SearchFilters): ListingFiltersInput => {
  const text = tidySearchText(filters.q);
  const rest = without(filters, 'q');
  return text === undefined ? { ...rest, cityId } : { ...rest, cityId, q: text };
};
