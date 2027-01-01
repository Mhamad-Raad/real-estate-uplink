import type { Listing } from '../domain/listing.ts';
import type { HousePhotographer } from '../domain/listing-photographer.ts';
import type { PlaceArea } from '../domain/listing-place.ts';
import type { PriceChange } from '../domain/price-history.ts';
import type { Deal, GeoPoint } from '../domain/vocabulary.ts';

/** A new house's id and the next number of the code sequence. */
export type ListingIdentity = { readonly id: string; readonly codeNumber: number };

/**
 * Columns worked out from the house in this layer (`listingRowOf`), so every adapter stores the
 * same values: `deal` and `payment` from the terms, `public_location` (the exact point, or
 * `approximatePoint` of it when hidden) and the normalised `search_text`.
 */
export type DerivedColumns = {
  readonly deal: Deal;
  readonly payment: 'cash' | 'installments' | null;
  readonly publicLocation: GeoPoint;
  readonly searchText: string;
};

export type ListingRow = { readonly listing: Listing; readonly derived: DerivedColumns };

/**
 * Where houses are kept. Every method runs on the open unit of work (`Transactions`), so a write
 * commits together with its price history and audit entry, or not at all.
 *
 * What the Drizzle adapter must keep:
 * - The table refuses a house without its area, location, prices, size, `furnished` or
 *   description, so location and area are publish requirements by construction.
 * - `version` guards everything publishing depends on. A database trigger on `media` (AFTER
 *   INSERT, UPDATE or DELETE, for each row) bumps `listings.version` and `updated_at` of the old
 *   and the new `listing_id` when a change is one reads or publishing can see: a ready file added
 *   or deleted, a file becoming ready or leaving ready, or a ready file changing house, order,
 *   kind, privacy, size, variants or placeholder. Upload progress and bytes or checksum writes do not. So
 *   a publish that read five photos fails with a version conflict when one was removed
 *   meanwhile. The trigger updates the house after the media row is locked, so every write to
 *   existing media locks the house first (`select ... for no key update`), even a write to one
 *   file or in one statement: a write that took a file first would wait for the house while a
 *   house-first write waits for that file. A move between houses locks both, the lower id first.
 *   These use cases never lock media. A tour and the files of its import do not bump it: no house
 *   write reads or writes them, and they have a version of their own.
 * - `owner_agreement_media_id` is `ON DELETE RESTRICT`: a house's agreement is replaced first, never cleared by a delete.
 * - `photoIds` holds only media with `kind = 'photo'`, `status = 'ready'` and not private, in order, and
 *   `ownerAgreementMediaId` is set only once that document is `ready`.
 */
export type ListingRepository = {
  /** Takes the next number from the code sequence; numbers are never handed out twice. */
  readonly nextIdentity: () => Promise<ListingIdentity>;
  /** The house with its ready photos in order, or null when there is none (or it was deleted). */
  readonly findById: (id: string) => Promise<Listing | null>;
  readonly insert: (row: ListingRow) => Promise<void>;
  /**
   * Writes the row only while the stored one still has `expectedVersion`, and answers whether it
   * did; the use case then throws a version conflict, which undoes the unit of work. It writes
   * what these use cases change (details, price, Featured place, photographer, status and
   * its times, the derived columns, the stamp), never the photos, tour or agreement, which the media and tours
   * modules own.
   */
  readonly update: (row: ListingRow, expectedVersion: number) => Promise<boolean>;
};

/**
 * The areas houses are saved into (#74). `lockForListing` reads the area through a share lock on
 * its row (`SELECT … FOR SHARE`, so it sees the latest committed row) and holds it until the
 * unit of work ends. While a house is saved into it, or published in it, the area cannot change
 * its kind or parent, or be archived, and the areas module's "in use" check waits for the house.
 * The use cases take this lock before they write the house row. It locks that one row only; the
 * areas module locks from an area up to its parent and never locks houses, so the two cannot
 * deadlock. Null when no such area exists.
 */
export type ListingAreas = {
  readonly lockForListing: (areaId: string) => Promise<PlaceArea | null>;
};

/**
 * The team members houses are given to, by name only. `lockForHouse` holds a share lock on the
 * staff row until the unit of work ends, so a photographer who is being switched off, or moved to
 * another role, cannot be given a house at the same moment. The team module never locks houses, so
 * the two cannot deadlock. Null when no such member exists.
 */
export type HousePhotographers = {
  readonly lockForHouse: (id: string) => Promise<HousePhotographer | null>;
  readonly find: (id: string) => Promise<HousePhotographer | null>;
  /** The active photographers, by name. */
  readonly listAvailable: () => Promise<readonly HousePhotographer[]>;
};

/**
 * One row of the price history (`listing_prices`). Fields map to its `field` column:
 * `official` → `official_price`, `ours` → `our_price`, `downPayment` → `down_payment`,
 * `monthlyPayment` → `monthly_payment`, `months` → `installment_months`, `deposit` → `deposit`.
 * Each row also keeps its basis: `currency`, `deal` and `rentPeriod` (null for a sale). The
 * adapter's task adds, in one migration, the `installment_months` value of the
 * `listing_price_field` enum and the `deal` (`deal_type`, NOT NULL) and `rent_period`
 * (`rent_period`, nullable) columns.
 */
export type PriceHistoryEntry = PriceChange & {
  readonly listingId: string;
  readonly changedBy: string;
  readonly changedAt: Date;
};

/** The price history: rows are only ever added. */
export type ListingPriceHistory = {
  readonly append: (entries: readonly PriceHistoryEntry[]) => Promise<void>;
};

/**
 * Dinars for one US dollar, from the settings, for a house's price in US cents. Read without a
 * lock: the worker compares every house with the rate each minute, so a house saved with a rate
 * that changed meanwhile is corrected then. Throws `ExchangeRateUnavailableError` (503) when the
 * settings were never written (`bootstrap-settings`).
 */
export type ExchangeRate = {
  readonly usdToIqd: () => Promise<number>;
};
