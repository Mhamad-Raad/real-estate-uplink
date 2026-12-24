import type { StaffListingQuery } from '@uplink/contracts';
import { normalizeSearchText } from '@uplink/i18n';
import { NotFoundError } from '../../../shared/kernel/errors.ts';
import { can, viewScope } from '../../../shared/kernel/permissions/index.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import type { Listing } from '../domain/listing.ts';
import { ensureMay } from './listing-writes.ts';
import type { ListingRepository } from './ports.ts';
import type {
  ListingPhoto,
  ListingPhotos,
  ListingPosition,
  ListingSlice,
  PriceHistoryPage,
  PriceHistoryReader,
  StaffListingOrder,
  StaffListingSearch,
} from './read-ports.ts';

/**
 * A house as one staff member may see it: with its photos, and whether the owner's name and
 * phone and the internal notes are theirs to see. Presenters leave those out otherwise.
 */
export type ListingView = {
  readonly listing: Listing;
  readonly photos: readonly ListingPhoto[];
  readonly showsPrivate: boolean;
};

export type ListingViewPage = {
  readonly items: readonly ListingView[];
  readonly next: ListingPosition | null;
};

export type ListingReadDependencies = {
  readonly listings: ListingRepository;
  readonly search: StaffListingSearch;
  readonly photos: ListingPhotos;
  readonly priceHistory: PriceHistoryReader;
};

const NEWEST_CHANGE_FIRST: StaffListingOrder = { by: 'updated', order: 'desc' };

/** The views of houses the actor has already been allowed to read or write. */
export const createListingViews =
  (photos: ListingPhotos) =>
  async (context: StaffContext, listings: readonly Listing[]): Promise<ListingView[]> => {
    const byListing = await photos.readyPhotos(listings.map(({ id }) => id));
    return listings.map((listing) => ({
      listing,
      photos: byListing.get(listing.id) ?? [],
      showsPrivate: can(context.actor, 'listing.viewPrivate', {
        assigneeId: listing.photographerId,
      }),
    }));
  };

/** The words a search looks for, in the one normalised form of search text. */
const wordsOf = (q: string | undefined) =>
  q === undefined ? [] : normalizeSearchText(q).split(' ').filter(Boolean);

/** The Houses table: every role sees it, photographers only the houses assigned to them. */
export const createListStaffListings = (deps: ListingReadDependencies) => {
  const views = createListingViews(deps.photos);
  return async (
    context: StaffContext,
    query: StaffListingQuery,
    slice: ListingSlice,
  ): Promise<ListingViewPage> => {
    const scope = viewScope(context.actor);
    const { q, sort, ...filters } = query;
    const filter = { ...filters, words: wordsOf(q) };
    const page = await deps.search.list(filter, sort ?? NEWEST_CHANGE_FIRST, scope, slice);
    return { items: await views(context, page.items), next: page.next };
  };
};

/** A house the actor may see, or `NotFoundError`. */
const readable = async (deps: ListingReadDependencies, context: StaffContext, id: string) => {
  const listing = await deps.listings.findById(id);
  if (listing === null) throw new NotFoundError('listing');
  ensureMay(context, 'dashboard.view', listing);
  return listing;
};

export const createGetStaffListing = (deps: ListingReadDependencies) => {
  const views = createListingViews(deps.photos);
  return async (context: StaffContext, id: string): Promise<ListingView> => {
    const [view] = await views(context, [await readable(deps, context, id)]);
    if (view === undefined) throw new NotFoundError('listing');
    return view;
  };
};

/** Every price change of a house, newest first, for anyone who may see the house. */
export const createListPriceHistory =
  (deps: ListingReadDependencies) =>
  async (context: StaffContext, id: string, slice: ListingSlice): Promise<PriceHistoryPage> => {
    await readable(deps, context, id);
    return deps.priceHistory.list(id, slice);
  };
