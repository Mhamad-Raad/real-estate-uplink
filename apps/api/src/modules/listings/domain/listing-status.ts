import { ListingStatusError, type PublishProblem } from './listing-errors.ts';
import type { PlaceArea } from './listing-place.ts';
import { dealOf, priceProblems, type ListingPrice } from './listing-price.ts';
import {
  type I18nText,
  type ListingStatus,
  PUBLIC_LISTING_STATUSES,
  type PublicListingStatus,
} from './vocabulary.ts';

/** A house needs this many ready photos before it can be published. */
export const MIN_PHOTOS_TO_PUBLISH = 5;

/**
 * The status machine (PLAN §6): draft, review, then published, held (reserved) and back, and
 * finally sold or rented; a rejected house goes back to draft. Archiving is always possible and
 * nothing comes back from it.
 */
const NEXT: Readonly<Record<ListingStatus, readonly ListingStatus[]>> = {
  draft: ['in_review', 'archived'],
  in_review: ['published', 'rejected', 'archived'],
  rejected: ['draft', 'archived'],
  published: ['reserved', 'sold', 'rented', 'archived'],
  reserved: ['published', 'sold', 'rented', 'archived'],
  sold: ['archived'],
  rented: ['archived'],
  archived: [],
};

type StatusSubject = { readonly status: ListingStatus; readonly price: ListingPrice };

/** The statuses a house can move to next. Sales end sold, rentals end rented. */
export const nextStatuses = ({ status, price }: StatusSubject): ListingStatus[] => {
  const otherDealsEnd = dealOf(price.terms) === 'rent' ? 'sold' : 'rented';
  return NEXT[status].filter((next) => next !== otherDealsEnd);
};

/** Sold and rented houses are closed: their deal is done. */
export const isClosed = (status: ListingStatus) => status === 'sold' || status === 'rented';

/** Customers see a house only in these statuses; a draft, a rejected or an archived one is gone. */
export const isPublicStatus = (status: ListingStatus): status is PublicListingStatus =>
  PUBLIC_LISTING_STATUSES.some((shown) => shown === status);

export type PublishSubject = StatusSubject & {
  readonly title: I18nText;
  /** Ready photos only. */
  readonly photoIds: readonly string[];
  readonly ownerAgreementMediaId: string | null;
};

/**
 * What a house still needs before it is published (PLAN §6): a Kurdish title, a valid price,
 * enough ready photos, the owner's signed agreement, and an area that is still active (null when
 * it is gone). A house always has an area and a location, so those need no check here.
 */
export const publishProblems = (
  listing: PublishSubject,
  area: PlaceArea | null,
): PublishProblem[] => [
  ...(listing.title.ckb.trim() === '' ? (['title'] as const) : []),
  ...(priceProblems(listing.price).length > 0 ? (['price'] as const) : []),
  ...(listing.photoIds.length < MIN_PHOTOS_TO_PUBLISH ? (['photos'] as const) : []),
  ...(listing.ownerAgreementMediaId === null ? (['owner_agreement'] as const) : []),
  // A gone area (null) counts as archived too.
  ...(area?.archivedAt !== null ? (['area_archived'] as const) : []),
];

/**
 * Throws unless the house may move to `to` now, publish requirements included. `area` is the
 * house's own area, read under the share lock.
 */
export const ensureStatusChange = (
  listing: PublishSubject,
  to: ListingStatus,
  area: PlaceArea | null,
) => {
  if (!nextStatuses(listing).includes(to)) throw new ListingStatusError(listing.status, to);
  if (to !== 'published') return;
  const missing = publishProblems(listing, area);
  if (missing.length > 0) throw new ListingStatusError(listing.status, to, missing);
};
