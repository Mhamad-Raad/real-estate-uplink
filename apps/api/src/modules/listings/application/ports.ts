import type { Listing } from '../domain/listing.ts';
import type { PlaceArea } from '../domain/listing-place.ts';
import type { PriceChange } from '../domain/price-history.ts';

/** A new house's id and the next number of the code sequence. */
export type ListingIdentity = { readonly id: string; readonly codeNumber: number };

/**
 * Where houses are kept. Every method runs on the open unit of work (`Transactions`), so a write
 * commits together with its price history and audit entry, or not at all.
 */
export type ListingRepository = {
  /** Takes the next number from the code sequence; numbers are never handed out twice. */
  readonly nextIdentity: () => Promise<ListingIdentity>;
  /** The house with its ready photos in order, or null when there is none (or it was deleted). */
  readonly findById: (id: string) => Promise<Listing | null>;
  readonly insert: (listing: Listing) => Promise<void>;
  /**
   * Writes `listing` only while the stored row still has `expectedVersion`, and answers whether it
   * did. The use case then throws a version conflict, which undoes the unit of work.
   */
  readonly update: (listing: Listing, expectedVersion: number) => Promise<boolean>;
};

/**
 * The areas houses are saved into (#74). `lockForListing` reads the area and holds a share lock
 * on its row (`FOR SHARE`) until the unit of work ends, so while a house is saved into it the
 * area cannot change its kind or parent, or be archived. It locks that one row only: the areas
 * module locks from an area up to its parent, so this order cannot deadlock with it. Null when
 * no such area exists.
 */
export type ListingAreas = {
  readonly lockForListing: (areaId: string) => Promise<PlaceArea | null>;
};

/** One row of the price history (`listing_prices`). */
export type PriceHistoryEntry = PriceChange & {
  readonly listingId: string;
  readonly changedBy: string;
  readonly changedAt: Date;
};

/** The price history: rows are only ever added. */
export type ListingPriceHistory = {
  readonly append: (entries: readonly PriceHistoryEntry[]) => Promise<void>;
};

/** Dinars for one US dollar, from the settings, for a house's price in US cents. */
export type ExchangeRate = {
  readonly usdToIqd: () => Promise<number>;
};
