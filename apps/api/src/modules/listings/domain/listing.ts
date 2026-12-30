import { VersionConflictError } from '../../../shared/kernel/errors.ts';
import { ensureValidFacts, type Facts } from './listing-facts.ts';
import { ListingPriceError, ListingRuleError } from './listing-errors.ts';
import { dealOf, ensureValidPrice, type ListingPrice } from './listing-price.ts';
import type { PlaceArea } from './listing-place.ts';
import { ensureStatusChange, isClosed } from './listing-status.ts';
import { toUsdCents } from './money.ts';
import type {
  DeedType,
  FeatureCode,
  GeoPoint,
  I18nText,
  ListingStatus,
  LocationPrecision,
  PropertyType,
} from './vocabulary.ts';

/** Who owns the house. Staff only: customers contact Uplink, never the owner. */
export type ListingOwner = { readonly name: string; readonly phone: string };

/** A place in the Featured row (1 comes first) until a moment in the future. */
export type FeaturedSlot = { readonly until: Date; readonly rank: number };

export const MAX_FEATURED_RANK = 100;

/** What staff write about a house, apart from its price and its place in the Featured row. */
export type ListingDetails = {
  readonly propertyType: PropertyType;
  readonly facts: Facts;
  readonly features: readonly FeatureCode[];
  readonly deedType?: DeedType | undefined;
  readonly areaId: string;
  readonly location: GeoPoint;
  readonly locationPrecision: LocationPrecision;
  readonly address?: I18nText | undefined;
  readonly title: I18nText;
  readonly description: I18nText;
  readonly owner: ListingOwner;
  readonly internalNotes?: string | undefined;
};

export type Listing = ListingDetails & {
  readonly id: string;
  /** As in UPL-0123, from `listingCodeOf`. */
  readonly code: string;
  readonly status: ListingStatus;
  readonly price: ListingPrice;
  /** Our price in US cents at the exchange rate of the last price change, for filters. */
  readonly priceUsdCents: number;
  readonly featured: FeaturedSlot | null;
  /** Ready photos, the cover first. */
  readonly photoIds: readonly string[];
  readonly tourId: string | null;
  readonly ownerAgreementMediaId: string | null;
  /** The photographer the house is assigned to; photographers work on these only. */
  readonly photographerId: string | null;
  readonly publishedAt: Date | null;
  /** When it was sold or rented. */
  readonly closedAt: Date | null;
  readonly createdBy: string;
  readonly updatedBy: string;
  readonly version: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly isSample: boolean;
};

/** Who writes and when. */
export type Stamp = { readonly actorId: string; readonly now: Date };

/** Staff write the version they read; anything else means someone changed it since. */
export const ensureVersion = (listing: Pick<Listing, 'version'>, version: number) => {
  if (listing.version !== version) throw new VersionConflictError('listing');
};

const ensureValidDetails = (details: ListingDetails) => {
  ensureValidFacts(details.propertyType, details.facts, details.features);
  if (details.title.ckb.trim() === '') throw new ListingRuleError('title_missing');
};

/** The longest a Featured place is booked ahead, so a forgotten one cannot sit there for years. */
export const MAX_FEATURED_MS = 365 * 24 * 60 * 60 * 1000;

const ensureValidSlot = (slot: FeaturedSlot, now: Date) => {
  if (!Number.isSafeInteger(slot.rank) || slot.rank < 1 || slot.rank > MAX_FEATURED_RANK) {
    throw new ListingRuleError('featured_rank');
  }
  const until = slot.until.getTime();
  if (until <= now.getTime()) throw new ListingRuleError('featured_until_past');
  if (until > now.getTime() + MAX_FEATURED_MS) throw new ListingRuleError('featured_until_too_far');
};

/** What staff write for a new house. */
export type ListingDraft = {
  readonly details: ListingDetails;
  readonly price: ListingPrice;
  readonly featured: FeaturedSlot | null;
};

/**
 * Checks a new house before it takes a code, so a refused one leaves no gap in the codes. A new
 * house is a draft, so it cannot have a Featured place yet.
 */
export const ensureValidNewListing = (draft: ListingDraft) => {
  ensureValidDetails(draft.details);
  ensureValidPrice(draft.price);
  if (draft.featured !== null) throw new ListingRuleError('featured_not_on_market');
};

export type NewListing = ListingDraft & {
  readonly id: string;
  readonly code: string;
  readonly usdToIqd: number;
};

/** A new house starts as a draft, at version 1, with no photos, tour or agreement yet. */
export const createListing = (input: NewListing, { actorId, now }: Stamp): Listing => {
  ensureValidNewListing(input);
  const { price } = input;
  return {
    ...input.details,
    id: input.id,
    code: input.code,
    status: 'draft',
    price,
    priceUsdCents: toUsdCents({ amount: price.ours, currency: price.currency }, input.usdToIqd),
    featured: null,
    photoIds: [],
    tourId: null,
    ownerAgreementMediaId: null,
    photographerId: null,
    publishedAt: null,
    closedAt: null,
    createdBy: actorId,
    updatedBy: actorId,
    version: 1,
    createdAt: now,
    updatedAt: now,
    isSample: false,
  };
};

/** The house with new details; its price, status and Featured place stay as they are. */
export const withDetails = (listing: Listing, details: ListingDetails): Listing => {
  ensureValidDetails(details);
  // Optional fields left out are cleared, not kept from before.
  const { deedType, address, internalNotes } = details;
  return { ...listing, ...details, deedType, address, internalNotes };
};

/**
 * The house with a new price. An archived house is final, so its price stays. A house that was
 * ever sold or rented keeps its deal, even once archived: a sale cannot turn into a rental after
 * the fact.
 */
export const withPrice = (listing: Listing, price: ListingPrice, usdToIqd: number): Listing => {
  if (listing.status === 'archived') throw new ListingPriceError(['listing_archived']);
  ensureValidPrice(price);
  if (listing.closedAt !== null && dealOf(price.terms) !== dealOf(listing.price.terms)) {
    throw new ListingPriceError(['deal_locked']);
  }
  const priceUsdCents = toUsdCents({ amount: price.ours, currency: price.currency }, usdToIqd);
  return { ...listing, price, priceUsdCents };
};

/** Only houses customers can find on the market get a Featured place. */
const isOnMarket = (status: ListingStatus) => status === 'published' || status === 'reserved';

/** When a status change happens, and the house's area as read under the share lock. */
export type StatusMove = { readonly now: Date; readonly area: PlaceArea | null };

/**
 * The house in its next status. Publishing the first time sets `publishedAt`; selling or renting
 * sets `closedAt`; leaving the market (sold, rented, archived) frees its Featured place.
 */
export const withStatus = (
  listing: Listing,
  to: ListingStatus,
  { now, area }: StatusMove,
): Listing => {
  ensureStatusChange(listing, to, area);
  return {
    ...listing,
    status: to,
    publishedAt: listing.publishedAt ?? (to === 'published' ? now : null),
    closedAt: isClosed(to) ? now : listing.closedAt,
    featured: isOnMarket(to) ? listing.featured : null,
  };
};

/**
 * The house in the Featured row at `slot`, or out of it. Only a published or reserved house is
 * put in it, for at most a year ahead; it leaves the row when it leaves the market.
 */
export const withFeatured = (listing: Listing, slot: FeaturedSlot | null, now: Date): Listing => {
  if (slot === null) return { ...listing, featured: null };
  if (!isOnMarket(listing.status)) throw new ListingRuleError('featured_not_on_market');
  ensureValidSlot(slot, now);
  return { ...listing, featured: slot };
};

/** Whether a Featured place still runs: it ends by itself at its time. */
export const isFeaturedAt = (until: Date | null, now: Date) =>
  until !== null && until.getTime() > now.getTime();

/** The house as saved by `actorId` now: the next version. */
export const stamped = (listing: Listing, { actorId, now }: Stamp): Listing => ({
  ...listing,
  updatedBy: actorId,
  updatedAt: now,
  version: listing.version + 1,
});
