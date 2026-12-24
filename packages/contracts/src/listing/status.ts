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
  const otherDealsEnd = dealOf(price.terms) === 'rent' ? 'sold' : 'rented';
  return NEXT[status].filter((next) => next !== otherDealsEnd);
};

export const canChangeListingStatus = (listing: StatusSubject, to: ListingStatus) =>
  nextListingStatuses(listing).includes(to);

/**
 * What the API says is still missing when it refuses to publish (`details.missing`). The form
 * checks photos and the agreement itself; the title, the price and an archived area only the API
 * sees, from data the form may not have.
 */
export const publishProblemCodes = [
  'title',
  'price',
  'photos',
  'owner_agreement',
  'area_archived',
] as const;
export type PublishProblem = (typeof publishProblemCodes)[number];

/**
 * What is still missing before a listing may be published, as codes the screens put in words.
 * Empty when it is ready.
 */
export const publishProblems = (
  listing: Pick<StaffListing, 'photos' | 'ownerAgreementMediaId'>,
): PublishProblem[] => [
  ...(listing.photos.length < MIN_PHOTOS_TO_PUBLISH ? (['photos'] as const) : []),
  ...(listing.ownerAgreementMediaId === null ? (['owner_agreement'] as const) : []),
];

/** Customers see a listing only while it is on the market, held, or just sold or rented. */
export const isPublicStatus = (status: ListingStatus): status is PublicListingStatus =>
  publicListingStatusSchema.safeParse(status).success;
