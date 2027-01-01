import type { AuditChange } from '../../audit/application/audit-trail.ts';
import type { ViewScope } from '../../../shared/kernel/permissions/index.ts';
import type { Listing } from '../domain/listing.ts';
import type { Deal, ListingStatus, PropertyType } from '../domain/vocabulary.ts';
import type { PriceHistoryEntry } from './ports.ts';

/** One re-encoded size of a photo; `key` is its storage key, which the presenter makes a URL. */
export type PhotoVariant = { readonly width: number; readonly key: string };

/** A ready photo as staff screens show it. */
export type ListingPhoto = {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  readonly placeholder: string | null;
  /** Smallest first. */
  readonly variants: readonly PhotoVariant[];
};

/** The ready photos of houses, in order, the cover first. */
export type ListingPhotos = {
  readonly readyPhotos: (
    listingIds: readonly string[],
  ) => Promise<ReadonlyMap<string, readonly ListingPhoto[]>>;
};

/**
 * What the Houses table filters by. `words` are normalised search words; each must be in the
 * house's own search text or in its area's or city's.
 */
export type StaffListingFilter = {
  readonly status?: ListingStatus | undefined;
  readonly deal?: Deal | undefined;
  readonly propertyType?: PropertyType | undefined;
  readonly cityId?: string | undefined;
  readonly areaId?: string | undefined;
  readonly code?: string | undefined;
  readonly words: readonly string[];
};

export type StaffListingOrder = {
  /** Last change, our price in US cents, or the code's number. */
  readonly by: 'updated' | 'price' | 'code';
  readonly order: 'asc' | 'desc';
};

/**
 * Where a page ended: the sort value of its last house and its id. `key` is a whole number (the
 * change time in microseconds, US cents, or the code's number), so a position never loses
 * precision on its way through a cursor.
 */
export type ListingPosition = { readonly key: number; readonly id: string };

export type ListingSlice = {
  readonly after: ListingPosition | null;
  readonly limit: number;
};

/** A house with its ready photos, read together. */
export type PhotographedListing = {
  readonly listing: Listing;
  readonly photos: readonly ListingPhoto[];
};

export type ListingPage = {
  readonly items: readonly PhotographedListing[];
  /** Null on the last page. */
  readonly next: ListingPosition | null;
};

/**
 * Reads houses for staff with their photos in the same query. Lists are newest change first unless
 * asked otherwise; deleted houses never show, and a scope for one photographer shows only the
 * houses assigned to them.
 */
export type StaffListingSearch = {
  /** One house that is not deleted, or null. Permissions are the use case's. */
  readonly find: (id: string) => Promise<PhotographedListing | null>;
  readonly list: (
    filter: StaffListingFilter,
    order: StaffListingOrder,
    scope: ViewScope,
    slice: ListingSlice,
  ) => Promise<ListingPage>;
};

/** A saved row of the price history. */
export type PriceHistoryRecord = PriceHistoryEntry & { readonly id: string };

export type PriceHistoryPage = {
  readonly items: readonly PriceHistoryRecord[];
  readonly next: ListingPosition | null;
};

/** The price history of one house, newest change first; positions key on the change time. */
export type PriceHistoryReader = {
  readonly list: (listingId: string, slice: ListingSlice) => Promise<PriceHistoryPage>;
};

/** A saved row of the house's audit log: who, when, and the parts that changed. */
export type ListingHistoryRecord = {
  readonly id: number;
  /** Null for a change the system made, not a person. */
  readonly actor: { readonly id: string; readonly name: string } | null;
  readonly before: AuditChange['before'];
  readonly after: AuditChange['after'];
  readonly at: Date;
};

/** Where a page of the audit log ended: the time in microseconds and the row's number. */
export type ListingHistoryPosition = { readonly key: number; readonly id: number };

export type ListingHistorySlice = {
  readonly after: ListingHistoryPosition | null;
  readonly limit: number;
};

export type HistoryPage<Item> = {
  readonly items: readonly Item[];
  readonly next: ListingHistoryPosition | null;
};

/** Only rows that touch one of these audited fields are read. */
export type ListingHistoryFilter = { readonly keys: readonly string[] };

/** What the audit log holds about one house, newest first. Permissions are the use case's. */
export type ListingHistoryReader = {
  readonly list: (
    listingId: string,
    filter: ListingHistoryFilter,
    slice: ListingHistorySlice,
  ) => Promise<HistoryPage<ListingHistoryRecord>>;
};
