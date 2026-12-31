import {
  type ChangeListingStatusRequest,
  type ListingWrite,
  type SaveListingRequest,
  type StaffListing,
  type PublishProblem,
  type StaffListingQuery,
  canChangeListingStatus,
  changeListingStatusRequestSchema,
  cityIdOf,
  dealOf,
  idempotencyKeySchema,
  listingSearchWords,
  listingWriteSchema,
  publishProblems,
  saveListingRequestSchema,
  staffListingQuerySchema,
} from '@uplink/contracts';
import { normalizeSearchText } from '@uplink/i18n';
import { isUplinkApiError } from '../errors.ts';
import type { StaffApi } from '../port.ts';
import { overview } from './overview.ts';
import { samplePhotoOrder } from './staff-listing-photos.ts';
import { samplePhotographerApi } from './staff-listing-photographer.ts';
import {
  ensureEditsHouses,
  ensureSeesHouse,
  ensureWorksOnMedia,
  listingsInReach,
  shownListing,
  shownPage,
} from './staff-listing-view.ts';
import {
  activityPriceChanges,
  canonical,
  checkFeatured,
  checkPrice,
  isOnMarket,
  isSameValue,
  isUnchanged,
  recordPriceHistory,
  sampleListingPriceWrites,
  stamped,
} from './staff-listing-prices.ts';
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

/** A house for a member who asked to see it. */
const findSeen = (store: SampleStore, id: string) => {
  const listing = findListing(store, id);
  ensureSeesHouse(store, listing);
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
  // By the code's number, as the API sorts: UPL-10000 comes after UPL-9999.
  code: (a: StaffListing, b: StaffListing) => Number(a.code.slice(4)) - Number(b.code.slice(4)),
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
  return listingsInReach(store)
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

const nextCode = (listings: readonly StaffListing[]) => {
  const highest = Math.max(0, ...listings.map(({ code }) => Number(code.slice(4))));
  return `UPL-${String(highest + 1).padStart(4, '0')}`;
};

const addListing = (store: SampleStore, fields: ListingWrite): StaffListing => {
  checkPlace(store, fields.areaId, { keep: null, onOffer: false });
  if (fields.featured !== null) {
    throw sampleError('VALIDATION_FAILED', 'Only a house on the market can be featured.', {
      rule: 'featured_not_on_market',
    });
  }
  const at = store.now().toISOString();
  const listing = stamped(store, null, {
    ...fields,
    id: store.newId('listing'),
    code: nextCode(store.state.listings),
    status: 'draft',
    priceUsdCents: 0,
    photos: [],
    tourId: null,
    ownerAgreementMediaId: null,
    photographerId: null,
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
  recordPriceHistory(store, listing.id, null, listing.price);
  record(store, {
    action: 'create',
    entity: 'listing',
    entityId: listing.id,
    entityLabel: listing.code,
    changes: [],
  });
  return listing;
};

/** Adds a house once per key. The API keeps a refusal for its key too, so a retry gets it again. */
const createListing = (store: SampleStore, write: ListingWrite, key: string): StaffListing => {
  const idempotencyKey = parseInput(idempotencyKeySchema, key);
  const fields = parseInput(listingWriteSchema, write);
  const sent = canonical(fields);
  const earlier = store.state.listingKeys.get(idempotencyKey);
  if (earlier !== undefined && earlier.sent !== sent) {
    throw sampleError('IDEMPOTENCY_KEY_REUSED', 'That key was sent with another house.');
  }
  if (earlier !== undefined) {
    if ('refusal' in earlier) throw earlier.refusal;
    return findListing(store, earlier.id);
  }
  try {
    const listing = addListing(store, fields);
    store.state.listingKeys.set(idempotencyKey, { sent, id: listing.id });
    return listing;
  } catch (error) {
    if (isUplinkApiError(error)) {
      store.state.listingKeys.set(idempotencyKey, { sent, refusal: error });
    }
    throw error;
  }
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
  photographerId: listing.photographerId,
  publishedAt: listing.publishedAt,
  closedAt: listing.closedAt,
  createdBy: listing.createdBy,
  updatedBy: listing.updatedBy,
  version: listing.version,
  createdAt: listing.createdAt,
  updatedAt: listing.updatedAt,
  isSample: listing.isSample,
});

/** The house rules a save must keep beside the form's own checks, as the API keeps them. */
const checkSave = (store: SampleStore, current: StaffListing, fields: ListingWrite) => {
  if (fields.featured !== null && !isSameValue(fields.featured, current.featured)) {
    checkFeatured(store, current, fields.featured);
  }
  if (!isSameValue(current.price, fields.price)) checkPrice(current, fields.price);
};

/** A save that changes nothing saves nothing, as in the API: no new version, no activity. */
const saveListing = (store: SampleStore, id: string, request: SaveListingRequest) => {
  const { version, listing: fields } = parseInput(saveListingRequestSchema, request);
  const current = findListing(store, id);
  checkVersion(current, version);
  checkPlace(store, fields.areaId, { keep: current.areaId, onOffer: false });
  if (isUnchanged(current, fields)) return current;
  checkSave(store, current, fields);
  const saved = stamped(store, current, { ...fields, ...systemFields(current) });
  const repriced = !isSameValue(current.price, saved.price);
  if (repriced) recordPriceHistory(store, id, current.price, saved.price);
  record(store, {
    action: repriced ? 'change_price' : 'update',
    entity: 'listing',
    entityId: id,
    entityLabel: saved.code,
    changes: activityPriceChanges(current.price, saved.price),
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
  const saved = stamped(store, current, {
    ...current,
    status,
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

const priceWrites = sampleListingPriceWrites(findListing, replaceListing);
const reorderPhotos = samplePhotoOrder(findListing, replaceListing);
const photographerApi = samplePhotographerApi(findListing, replaceListing);

type ListingsApi = Pick<
  StaffApi,
  | 'getOverview'
  | 'listListings'
  | 'getListing'
  | 'createListing'
  | 'saveListing'
  | 'changeListingStatus'
  | 'setListingPrices'
  | 'featureListing'
  | 'unfeatureListing'
  | 'listListingPrices'
  | 'reorderListingPhotos'
  | 'assignPhotographer'
  | 'listHousePhotographers'
>;

export const sampleListingsApi = (store: SampleStore): ListingsApi => {
  /** A house write as the acting member: refused unless they edit houses, answered as they see it. */
  const write = (options: Parameters<typeof answer>[1], run: () => StaffListing) =>
    answer(store, options, () => {
      ensureEditsHouses(store);
      return shownListing(store, run());
    });
  return {
    ...photographerApi(store),
    getOverview: (options) => answer(store, options, () => overview(store)),
    listListings: (query, page, options) =>
      answer(store, options, () => shownPage(store, paginate(listListings(store, query), page))),
    getListing: (id, options) =>
      answer(store, options, () => shownListing(store, findSeen(store, id))),
    createListing: (listing, options) =>
      write(options, () => createListing(store, listing, options.idempotencyKey)),
    saveListing: (id, request, options) => write(options, () => saveListing(store, id, request)),
    changeListingStatus: (id, request, options) =>
      write(options, () => changeStatus(store, id, request)),
    setListingPrices: (id, request, options) =>
      write(options, () => priceWrites.setPrices(store, id, request)),
    featureListing: (id, request, options) =>
      write(options, () => priceWrites.feature(store, id, request)),
    unfeatureListing: (id, request, options) =>
      write(options, () => priceWrites.unfeature(store, id, request)),
    listListingPrices: (id, page, options) =>
      answer(store, options, () => {
        findSeen(store, id);
        return priceWrites.listPrices(store, id, page);
      }),
    reorderListingPhotos: (id, request, options) =>
      answer(store, options, () => {
        ensureWorksOnMedia(store, findListing(store, id));
        return reorderPhotos(store, id, request);
      }),
  };
};
