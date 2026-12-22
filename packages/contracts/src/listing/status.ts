import type { ListingStatus, PublicListingStatus } from '../shared/enums.ts';
import { publicListingStatusSchema } from '../shared/enums.ts';
import type { StaffListing } from './listing-staff.ts';
import { dealOf } from './price.ts';

/** A house needs this many ready photos before it can be published. */
export const MIN_PHOTOS_TO_PUBLISH = 5;

/**
 * The status machine (PLAN §6). Archiving is always possible; the API allows it only to admins.
 * The API domain enforces it; the dashboard uses it to offer only the next steps.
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

type StatusSubject = Pick<StaffListing, 'status' | 'price'>;

/** The statuses a listing can move to next. Sales end sold, rentals end rented. */
export const nextListingStatuses = ({ status, price }: StatusSubject): ListingStatus[] => {
  const closed = dealOf(price.terms) === 'rent' ? 'sold' : 'rented';
  return NEXT[status].filter((next) => next !== closed);
};

export const canChangeListingStatus = (listing: StatusSubject, to: ListingStatus) =>
  nextListingStatuses(listing).includes(to);

/** What is still missing before a listing may be published. Empty when it is ready. */
export const publishProblems = (
  listing: Pick<StaffListing, 'photos' | 'ownerAgreementMediaId'>,
): string[] => [
  ...(listing.photos.length < MIN_PHOTOS_TO_PUBLISH
    ? [`At least ${MIN_PHOTOS_TO_PUBLISH} photos are needed.`]
    : []),
  ...(listing.ownerAgreementMediaId === null ? ['The owner agreement is missing.'] : []),
];

/** Customers see a listing only while it is on the market, held, or just sold or rented. */
export const isPublicStatus = (status: ListingStatus): status is PublicListingStatus =>
  publicListingStatusSchema.safeParse(status).success;
