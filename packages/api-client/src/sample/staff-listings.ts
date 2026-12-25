import {
  type ChangeListingStatusRequest,
  type ReorderListingPhotosRequest,
  type ListingWrite,
  type SaveListingRequest,
  type StaffListing,
  type ListingStatus,
  type PublishProblem,
  type StaffListingQuery,
  type StaffPrice,
  canChangeListingStatus,
  changeListingStatusRequestSchema,
  cityIdOf,
  dealOf,
  listingSearchWords,
  listingWriteSchema,
  publishProblems,
  reorderListingPhotosRequestSchema,
  saveListingRequestSchema,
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

export const findListing = (store: SampleStore, id: string) => {
  const listing = store.state.listings.find((item) => item.id === id);
  if (!listing) throw notFound('The house');
  return listing;
};

export const replaceListing = (store: SampleStore, listing: StaffListing) => {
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

/** Only houses customers can find on the market get a Featured place, as in the API. */
const isOnMarket = (status: ListingStatus) => status === 'published' || status === 'reserved';

const featuredNotOnMarket = () =>
  sampleError('VALIDATION_FAILED', 'Only a house on the market can be featured.', {
    rule: 'featured_not_on_market',
  });

const createListing = (store: SampleStore, write: ListingWrite): StaffListing => {
  const fields = parseInput(listingWriteSchema, write);
  checkPlace(store, fields.areaId, { keep: null, onOffer: false });
  if (fields.featured !== null) throw featuredNotOnMarket();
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

const isSameFeatured = (a: StaffListing['featured'], b: StaffListing['featured']) =>
  a?.until === b?.until && a?.rank === b?.rank;

const priceRefusal = (current: StaffListing, price: StaffPrice) => {
  if (current.status === 'archived') return 'listing_archived';
  if (current.closedAt !== null && dealOf(price.terms) !== dealOf(current.price.terms)) {
    return 'deal_locked';
  }
  return null;
};

/** The house rules a save must keep beside the form's own checks, as the API keeps them. */
const checkSave = (current: StaffListing, fields: ListingWrite) => {
  const featuring = fields.featured !== null && !isSameFeatured(fields.featured, current.featured);
  if (featuring && !isOnMarket(current.status)) throw featuredNotOnMarket();
  if (priceChanges(current.price, fields.price).length === 0) return;
  const problem = priceRefusal(current, fields.price);
  if (problem !== null) {
    throw sampleError('LISTING_PRICE_INVALID', 'That price cannot be set now.', {
      problems: [problem],
    });
  }
};

const saveListing = (store: SampleStore, id: string, request: SaveListingRequest) => {
  const { version, listing: fields } = parseInput(saveListingRequestSchema, request);
  const current = findListing(store, id);
  checkVersion(current, version);
  checkPlace(store, fields.areaId, { keep: current.areaId, onOffer: false });
  checkSave(current, fields);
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

/** What publishing still needs, the area included: customers no longer see an archived one. */
const publishMissing = (store: SampleStore, listing: StaffListing): PublishProblem[] => {
  const area = store.state.areas.find(({ id }) => id === listing.areaId);
  // A missing area counts as archived: customers cannot see it either.
  const archived = area?.archivedAt !== null;
  return [...publishProblems(listing), ...(archived ? (['area_archived'] as const) : [])];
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
  const missing = status === 'published' ? publishMissing(store, current) : [];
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
    featured: isOnMarket(status) ? current.featured : null,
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

const reorderPhotos = (store: SampleStore, id: string, request: ReorderListingPhotosRequest) => {
  const { version, photoIds } = parseInput(reorderListingPhotosRequestSchema, request);
  const current = findListing(store, id);
  checkVersion(current, version);
  const byId = new Map(current.photos.map((photo) => [photo.id, photo]));
  const photos = photoIds.flatMap((photoId) => byId.get(photoId) ?? []);
  if (photos.length !== current.photos.length || photoIds.length !== photos.length) {
    throw sampleError('VALIDATION_FAILED', 'Send every photo of the house, each once.');
  }
  const saved = stamped(store, { ...current, photos, version: version + 1 });
  record(store, {
    action: 'update',
    entity: 'listing',
    entityId: id,
    entityLabel: saved.code,
    changes: [{ field: 'photos', before: null, after: null }],
  });
  return replaceListing(store, saved);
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
  | 'reorderListingPhotos'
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
  reorderListingPhotos: (id, request, options) =>
    answer(store, options, () => reorderPhotos(store, id, request)),
});
