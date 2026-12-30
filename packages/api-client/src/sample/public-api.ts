import {
  type AppConfig,
  type Area,
  type City,
  type FilterContext,
  type Home,
  type ListingCard,
  type ListingFilters,
  type ListingFiltersInput,
  type StaffHomeSection,
  type StaffListing,
  cityIdOf,
  filterListings,
  idSchema,
  listingCodeSchema,
  listingFiltersSchema,
  localeSchema,
  localizeTour,
  toListingCard,
  toListingDetail,
  toMapPin,
} from '@uplink/contracts';
import { normalizeSearchText } from '@uplink/i18n';
import type { PublicApi } from '../port.ts';
import { publicWrites } from './public-writes.ts';
import {
  type SampleStore,
  answer,
  notFound,
  paginate,
  parseInput,
  presentContext,
} from './store.ts';

const MAX_PINS = 2_000;
const MAX_SIMILAR = 6;

export const filterContext = (store: SampleStore): FilterContext => {
  const tours = presentContext(store).tourSceneCounts;
  return {
    areas: new Map(store.state.areas.map((area) => [area.id, area])),
    usdToIqd: store.state.settings.usdToIqd,
    hasTour: ({ tourId }) => tourId !== null && tours?.has(tourId) === true,
    hotScores: store.state.hotScores,
    normalizeText: normalizeSearchText,
  };
};

const search = (store: SampleStore, filters: ListingFilters) =>
  filterListings(store.state.listings, filters, filterContext(store));

const cards = (store: SampleStore, listings: readonly StaffListing[]): ListingCard[] => {
  const context = presentContext(store);
  return listings.flatMap((listing) => toListingCard(listing, context) ?? []);
};

const findPublic = (store: SampleStore, code: string) => {
  const wanted = parseInput(listingCodeSchema, code);
  const listing = store.state.listings.find((item) => item.code === wanted);
  const detail = listing && toListingDetail(listing, presentContext(store));
  if (!listing || !detail) throw notFound(`The house ${code}`);
  return { listing, detail };
};

const sectionItems = (store: SampleStore, section: StaffHomeSection, cityId: string) => {
  const inCity = (sort: ListingFilters['sort']) => search(store, { cityId, sort });
  switch (section.type) {
    case 'featured':
      return cards(store, inCity('newest'))
        .filter(({ isFeatured }) => isFeatured)
        .sort((a, b) => featuredRank(store, a.id) - featuredRank(store, b.id));
    case 'hot':
      return cards(store, inCity('hot'));
    case 'latest':
      return cards(store, inCity('newest'));
    case 'manual': {
      const shown = new Set(inCity('newest').map(({ id }) => id));
      const picked = section.itemIds.flatMap(
        (id) => store.state.listings.find((item) => item.id === id) ?? [],
      );
      return cards(
        store,
        picked.filter(({ id }) => shown.has(id)),
      );
    }
    case 'saved_filter':
      return cards(
        store,
        search(store, { ...section.filter, cityId, sort: section.filter?.sort ?? 'newest' }),
      );
  }
};

const featuredRank = (store: SampleStore, id: string) =>
  store.state.listings.find((listing) => listing.id === id)?.featured?.rank ??
  Number.MAX_SAFE_INTEGER;

const home = (store: SampleStore, cityId: string): Home => {
  const wanted = parseInput(idSchema, cityId);
  const city = store.state.areas.find(({ id, kind }) => id === wanted && kind === 'city');
  if (!city) throw notFound('The city');
  const sections = store.state.homeSections
    .filter(({ isActive, cityId: only }) => isActive && (only === null || only === cityId))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((section) => ({
      id: section.id,
      type: section.type,
      layout: section.layout,
      title: section.title,
      items: sectionItems(store, section, cityId).slice(0, section.maxItems),
    }))
    .filter(({ items }) => items.length > 0);
  return { cityId, sections };
};

type Terms = StaffListing['price']['terms'];

/** A monthly rent and a yearly one are not comparable amounts. */
const isOnSameTerms = (a: Terms, b: Terms) =>
  a.kind === 'rent' && b.kind === 'rent' ? a.period === b.period : a.kind === b.kind;

const similar = (store: SampleStore, code: string): ListingCard[] => {
  const { listing, detail } = findPublic(store, code);
  const matches = search(store, { cityId: detail.area.cityId, sort: 'newest' }).filter(
    (other) => other.id !== listing.id && isOnSameTerms(other.price.terms, listing.price.terms),
  );
  const distance = (other: StaffListing) =>
    Math.abs(other.priceUsdCents - listing.priceUsdCents) *
    (other.propertyType === listing.propertyType ? 1 : 2);
  return cards(store, matches.sort((a, b) => distance(a) - distance(b)).slice(0, MAX_SIMILAR));
};

const areasOf = (store: SampleStore, cityId: string): Area[] => {
  const wanted = parseInput(idSchema, cityId);
  const byId = new Map(store.state.areas.map((area) => [area.id, area]));
  const city = byId.get(wanted);
  const isOffered = store.state.settings.cityIds.includes(wanted);
  if (city?.kind !== 'city' || city.archivedAt !== null || !isOffered) {
    throw notFound('The city');
  }
  return store.state.areas
    .filter(({ id, archivedAt }) => archivedAt === null && cityIdOf(id, byId) === wanted)
    .map(({ id, parentId, kind, name, centroid }) => ({ id, parentId, kind, name, centroid }));
};

/** The cities on offer, in their order, that are ready to show on the map. */
const offeredCities = ({ state }: SampleStore): City[] =>
  state.settings.cityIds.flatMap((cityId) => {
    const area = state.areas.find(({ id }) => id === cityId);
    if (area?.kind !== 'city' || area.archivedAt !== null) return [];
    const { centroid, mapView } = area;
    if (centroid === null || mapView === null) return [];
    return [{ id: area.id, name: area.name, center: centroid, ...mapView }];
  });

const appConfig = (store: SampleStore): AppConfig => {
  const { settings } = store.state;
  return {
    contact: settings.contact,
    minSupportedVersion: settings.minSupportedVersion,
    exchangeRate: { usdToIqd: settings.usdToIqd, updatedAt: settings.usdToIqdUpdatedAt },
    cities: offeredCities(store),
    featureFlags: settings.featureFlags,
  };
};

const parseFilters = (filters: ListingFiltersInput) => parseInput(listingFiltersSchema, filters);

export const samplePublicApi = (store: SampleStore): PublicApi => ({
  getAppConfig: (options) => answer(store, options, () => appConfig(store)),
  getHome: (cityId, options) => answer(store, options, () => home(store, cityId)),
  searchListings: (filters, page, options) =>
    answer(store, options, () =>
      paginate(cards(store, search(store, parseFilters(filters))), page),
    ),
  listMapPins: (filters, options) =>
    answer(store, options, () => {
      const context = presentContext(store);
      return search(store, parseFilters(filters))
        .slice(0, MAX_PINS)
        .flatMap((listing) => toMapPin(listing, context) ?? []);
    }),
  getListing: (code, options) => answer(store, options, () => findPublic(store, code).detail),
  getTour: (code, locale, options) =>
    answer(store, options, () => {
      const { listing } = findPublic(store, code);
      const tour = store.state.tours.find(
        ({ id, status }) => id === listing.tourId && status === 'published',
      );
      if (!tour) throw notFound(`The tour of ${code}`);
      return localizeTour(tour, parseInput(localeSchema, locale));
    }),
  listSimilar: (code, options) => answer(store, options, () => similar(store, code)),
  listAreas: (cityId, options) => answer(store, options, () => areasOf(store, cityId)),
  ...publicWrites(store),
});
