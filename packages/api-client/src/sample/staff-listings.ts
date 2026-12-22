import {
  type ChangeListingStatusRequest,
  type ListingWrite,
  type SaveListingRequest,
  type SaveTourRequest,
  type StaffListing,
  type StaffListingQuery,
  type StaffPrice,
  type ChangeTourStatusRequest,
  changeTourStatusRequestSchema,
  type StaffTour,
  canChangeListingStatus,
  changeListingStatusRequestSchema,
  cityIdOf,
  dealOf,
  listingSearchWords,
  listingWriteSchema,
  publishProblems,
  saveListingRequestSchema,
  saveTourRequestSchema,
  staffListingQuerySchema,
  toUsdCents,
} from '@uplink/contracts';
import { normalizeSearchText } from '@uplink/i18n';
import type { StaffApi } from '../port.ts';
import { overview } from './overview.ts';
import {
  type SampleStore,
  answer,
  checkPlace,
  checkVersion,
  notFound,
  paginate,
  parseInput,
  record,
  sampleError,
} from './store.ts';

const findListing = (store: SampleStore, id: string) => {
  const listing = store.state.listings.find((item) => item.id === id);
  if (!listing) throw notFound('The house');
  return listing;
};

const replaceListing = (store: SampleStore, listing: StaffListing) => {
  store.state.listings = store.state.listings.map((item) =>
    item.id === listing.id ? listing : item,
  );
  return listing;
};

const SORTERS = {
  updated: (a: StaffListing, b: StaffListing) => a.updatedAt.localeCompare(b.updatedAt),
  price: (a: StaffListing, b: StaffListing) => a.priceUsdCents - b.priceUsdCents,
  code: (a: StaffListing, b: StaffListing) => a.code.localeCompare(b.code),
} as const;

const listListings = (store: SampleStore, query: StaffListingQuery) => {
  const { status, deal, propertyType, cityId, areaId, code, q, sort } = parseInput(
    staffListingQuerySchema,
    query,
  );
  const areas = new Map(store.state.areas.map((area) => [area.id, area]));
  const words = q === undefined ? [] : normalizeSearchText(q).split(' ').filter(Boolean);
  const { by, order } = sort ?? { by: 'updated', order: 'desc' };
  const direction = order === 'asc' ? 1 : -1;
  return store.state.listings
    .filter((listing) => status === undefined || listing.status === status)
    .filter((listing) => deal === undefined || dealOf(listing.price.terms) === deal)
    .filter((listing) => propertyType === undefined || listing.propertyType === propertyType)
    .filter((listing) => cityId === undefined || cityIdOf(listing.areaId, areas) === cityId)
    .filter((listing) => areaId === undefined || listing.areaId === areaId)
    .filter((listing) => code === undefined || listing.code === code)
    .filter((listing) => {
      const text = normalizeSearchText(listingSearchWords(listing, areas));
      return words.every((word) => text.includes(word));
    })
    .sort((a, b) => direction * SORTERS[by](a, b) || a.id.localeCompare(b.id));
};

/** Fields every write sets: who, when, the next version and the price in US cents. */
const stamped = (store: SampleStore, listing: StaffListing): StaffListing => ({
  ...listing,
  priceUsdCents: toUsdCents(
    { amount: listing.price.ours, currency: listing.price.currency },
    store.state.settings.usdToIqd,
  ),
  updatedBy: store.actor.id,
  updatedAt: store.now().toISOString(),
});

const nextCode = (listings: readonly StaffListing[]) => {
  const highest = Math.max(0, ...listings.map(({ code }) => Number(code.slice(4))));
  return `UPL-${String(highest + 1).padStart(4, '0')}`;
};

const createListing = (store: SampleStore, write: ListingWrite): StaffListing => {
  const fields = parseInput(listingWriteSchema, write);
  checkPlace(store, fields.areaId);
  const at = store.now().toISOString();
  const listing = stamped(store, {
    ...fields,
    id: store.newId('listing'),
    code: nextCode(store.state.listings),
    status: 'draft',
    priceUsdCents: 0,
    photos: [],
    tourId: null,
    ownerAgreementMediaId: null,
    publishedAt: null,
    closedAt: null,
    createdBy: store.actor.id,
    updatedBy: store.actor.id,
    version: 1,
    createdAt: at,
    updatedAt: at,
    isSample: true,
  });
  store.state.listings = [listing, ...store.state.listings];
  record(store, {
    action: 'create',
    entity: 'listing',
    entityId: listing.id,
    entityLabel: listing.code,
    changes: [],
  });
  return listing;
};

/** What staff do not write themselves; a save keeps these and replaces everything else. */
const systemFields = (listing: StaffListing) => ({
  id: listing.id,
  code: listing.code,
  status: listing.status,
  priceUsdCents: listing.priceUsdCents,
  photos: listing.photos,
  tourId: listing.tourId,
  ownerAgreementMediaId: listing.ownerAgreementMediaId,
  publishedAt: listing.publishedAt,
  closedAt: listing.closedAt,
  createdBy: listing.createdBy,
  updatedBy: listing.updatedBy,
  version: listing.version,
  createdAt: listing.createdAt,
  updatedAt: listing.updatedAt,
  isSample: listing.isSample,
});

/** Every price field that changed; amounts carry their currency so units never mix. */
const priceChanges = (before: StaffPrice, after: StaffPrice) => {
  const money = (price: StaffPrice, amount: number) => `${String(amount)} ${price.currency}`;
  return [
    {
      field: 'official',
      before: money(before, before.official),
      after: money(after, after.official),
    },
    { field: 'ours', before: money(before, before.ours), after: money(after, after.ours) },
    { field: 'terms', before: JSON.stringify(before.terms), after: JSON.stringify(after.terms) },
  ].filter((change) => change.before !== change.after);
};

const saveListing = (store: SampleStore, id: string, request: SaveListingRequest) => {
  const { version, listing: fields } = parseInput(saveListingRequestSchema, request);
  const current = findListing(store, id);
  checkVersion(current, version);
  checkPlace(store, fields.areaId);
  const saved = stamped(store, { ...fields, ...systemFields(current), version: version + 1 });
  const changes = priceChanges(current.price, saved.price);
  record(store, {
    action: changes.length > 0 ? 'change_price' : 'update',
    entity: 'listing',
    entityId: id,
    entityLabel: saved.code,
    changes,
  });
  return replaceListing(store, saved);
};

const changeStatus = (store: SampleStore, id: string, request: ChangeListingStatusRequest) => {
  const { version, status } = parseInput(changeListingStatusRequestSchema, request);
  const current = findListing(store, id);
  checkVersion(current, version);
  if (!canChangeListingStatus(current, status)) {
    throw sampleError(
      'LISTING_STATUS_INVALID',
      `A ${current.status} house cannot become ${status}.`,
    );
  }
  const missing = status === 'published' ? publishProblems(current) : [];
  if (missing.length > 0) {
    throw sampleError('LISTING_STATUS_INVALID', 'The house is not ready to publish.', { missing });
  }
  const at = store.now().toISOString();
  const closes = status === 'sold' || status === 'rented';
  const saved = stamped(store, {
    ...current,
    status,
    version: version + 1,
    publishedAt: current.publishedAt ?? (status === 'published' ? at : null),
    closedAt: closes ? at : current.closedAt,
  });
  record(store, {
    action: 'change_status',
    entity: 'listing',
    entityId: id,
    entityLabel: saved.code,
    changes: [{ field: 'status', before: current.status, after: status }],
  });
  return replaceListing(store, saved);
};

const saveTour = (store: SampleStore, listingId: string, request: SaveTourRequest): StaffTour => {
  const { version, tour } = parseInput(saveTourRequestSchema, request);
  const listing = findListing(store, listingId);
  const current = store.state.tours.find((item) => item.listingId === listingId);
  if (current) checkVersion(current, version);
  const at = store.now().toISOString();
  const saved: StaffTour = current
    ? { ...current, ...tour, version: version + 1, updatedAt: at }
    : {
        ...tour,
        id: store.newId('tour'),
        listingId,
        status: 'draft',
        version: 1,
        publishedAt: null,
        updatedAt: at,
      };
  store.state.tours = [saved, ...store.state.tours.filter((item) => item.id !== saved.id)];
  if (listing.tourId !== saved.id) replaceListing(store, { ...listing, tourId: saved.id });
  record(store, {
    action: 'update',
    entity: 'tour',
    entityId: saved.id,
    entityLabel: listing.code,
    changes: [],
  });
  return saved;
};

const findTour = (store: SampleStore, listingId: string) => {
  const tour = store.state.tours.find((item) => item.listingId === listingId);
  if (!tour) throw notFound('The tour');
  return tour;
};

const changeTourStatus = (
  store: SampleStore,
  listingId: string,
  request: ChangeTourStatusRequest,
): StaffTour => {
  const { version, status } = parseInput(changeTourStatusRequestSchema, request);
  const listing = findListing(store, listingId);
  const current = findTour(store, listingId);
  checkVersion(current, version);
  const at = store.now().toISOString();
  const saved: StaffTour = {
    ...current,
    status,
    version: version + 1,
    publishedAt: status === 'published' ? at : current.publishedAt,
    updatedAt: at,
  };
  store.state.tours = store.state.tours.map((item) => (item.id === saved.id ? saved : item));
  record(store, {
    action: status === 'published' ? 'publish' : 'change_status',
    entity: 'tour',
    entityId: saved.id,
    entityLabel: listing.code,
    changes: [{ field: 'status', before: current.status, after: status }],
  });
  return saved;
};

export const sampleListingsApi = (
  store: SampleStore,
): Pick<
  StaffApi,
  | 'getOverview'
  | 'listListings'
  | 'getListing'
  | 'createListing'
  | 'saveListing'
  | 'changeListingStatus'
  | 'getTour'
  | 'saveTour'
  | 'changeTourStatus'
> => ({
  getOverview: (options) => answer(store, options, () => overview(store)),
  listListings: (query, page, options) =>
    answer(store, options, () => paginate(listListings(store, query), page)),
  getListing: (id, options) => answer(store, options, () => findListing(store, id)),
  createListing: (listing, options) => answer(store, options, () => createListing(store, listing)),
  saveListing: (id, request, options) =>
    answer(store, options, () => saveListing(store, id, request)),
  changeListingStatus: (id, request, options) =>
    answer(store, options, () => changeStatus(store, id, request)),
  getTour: (listingId, options) =>
    answer(store, options, () => {
      findListing(store, listingId);
      return store.state.tours.find((tour) => tour.listingId === listingId) ?? null;
    }),
  saveTour: (listingId, request, options) =>
    answer(store, options, () => saveTour(store, listingId, request)),
  changeTourStatus: (listingId, request, options) =>
    answer(store, options, () => changeTourStatus(store, listingId, request)),
});
