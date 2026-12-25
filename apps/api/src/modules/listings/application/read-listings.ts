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
  PhotographedListing,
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
  readonly priceHistory: PriceHistoryReader;
};

const NEWEST_CHANGE_FIRST: StaffListingOrder = { by: 'updated', order: 'desc' };

const viewOf = (context: StaffContext, { listing, photos }: PhotographedListing): ListingView => ({
  listing,
  photos,
  showsPrivate: can(context.actor, 'listing.viewPrivate', { assigneeId: listing.photographerId }),
});

/** The views of houses the actor has already been allowed to write, as answers to the write. */
export const createListingViews =
  (photos: ListingPhotos) =>
  async (context: StaffContext, listings: readonly Listing[]): Promise<ListingView[]> => {
    const byListing = await photos.readyPhotos(listings.map(({ id }) => id));
    return listings.map((listing) =>
      viewOf(context, { listing, photos: byListing.get(listing.id) ?? [] }),
    );
  };

/** The words a search looks for, in the one normalised form of search text. */
const wordsOf = (q: string | undefined) =>
  q === undefined ? [] : normalizeSearchText(q).split(' ').filter(Boolean);

/** The Houses table: every role sees it, photographers only the houses assigned to them. */
export const createListStaffListings =
  (deps: ListingReadDependencies) =>
  async (
    context: StaffContext,
    query: StaffListingQuery,
    slice: ListingSlice,
  ): Promise<ListingViewPage> => {
    const scope = viewScope(context.actor);
    const { q, sort, ...filters } = query;
    const filter = { ...filters, words: wordsOf(q) };
    const page = await deps.search.list(filter, sort ?? NEWEST_CHANGE_FIRST, scope, slice);
    return { items: page.items.map((item) => viewOf(context, item)), next: page.next };
  };

export const createGetStaffListing =
  (deps: ListingReadDependencies) =>
  async (context: StaffContext, id: string): Promise<ListingView> => {
    const found = await deps.search.find(id);
    if (found === null) throw new NotFoundError('listing');
    ensureMay(context, 'dashboard.view', found.listing);
    return viewOf(context, found);
  };

/** Every price change of a house, newest first, for anyone who may see the house. */
export const createListPriceHistory =
  (deps: ListingReadDependencies) =>
  async (context: StaffContext, id: string, slice: ListingSlice): Promise<PriceHistoryPage> => {
    const listing = await deps.listings.findById(id);
    if (listing === null) throw new NotFoundError('listing');
    ensureMay(context, 'dashboard.view', listing);
    return deps.priceHistory.list(id, slice);
  };
