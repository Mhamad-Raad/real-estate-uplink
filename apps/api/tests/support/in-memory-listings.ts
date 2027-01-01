import type { AuditLogRepository } from '../../src/modules/audit/application/audit-log-repository.ts';
import { createAuditTrail } from '../../src/modules/audit/application/audit-trail.ts';
import type { AuditEntry } from '../../src/modules/audit/domain/audit-entry.ts';
import type { ListingWriteDependencies } from '../../src/modules/listings/application/listing-writes.ts';
import type {
  DerivedColumns,
  HousePhotographers,
  ListingAreas,
  ListingPriceHistory,
  ListingRepository,
  PriceHistoryEntry,
} from '../../src/modules/listings/application/ports.ts';
import type { Listing } from '../../src/modules/listings/domain/listing.ts';
import {
  canTakeHouses,
  type HousePhotographer,
} from '../../src/modules/listings/domain/listing-photographer.ts';
import type { ListingReadDependencies } from '../../src/modules/listings/application/read-listings.ts';
import type {
  HistoryPage,
  ListingHistoryReader,
  ListingHistoryRecord,
  ListingHistorySlice,
  ListingPhotos,
} from '../../src/modules/listings/application/read-ports.ts';
import type { PlaceArea } from '../../src/modules/listings/domain/listing-place.ts';
import type { Transactions } from '../../src/shared/kernel/transactions.ts';

type State = {
  listings: Map<string, Listing>;
  derived: Map<string, DerivedColumns>;
  history: PriceHistoryEntry[];
  audit: AuditEntry[];
  lastCodeNumber: number;
};

const copy = (state: State): State => ({
  listings: new Map(state.listings),
  derived: new Map(state.derived),
  history: [...state.history],
  audit: [...state.audit],
  lastCodeNumber: state.lastCodeNumber,
});

/** A page of audit rows in the order given, of those that hold one of `keys`, as Postgres picks. */
export const pageOfRecords = (
  rows: readonly ListingHistoryRecord[],
  keys: readonly string[],
  { after, limit }: ListingHistorySlice,
): HistoryPage<ListingHistoryRecord> => {
  const told = rows.filter((row) => keys.some((key) => key in { ...row.before, ...row.after }));
  const start = after === null ? 0 : told.findIndex(({ id }) => id === after.id) + 1;
  const items = told.slice(start, start + limit);
  const last = items.at(-1);
  const hasMore = told.length > start + limit && last !== undefined;
  return { items, next: hasMore ? { key: last.at.getTime() * 1000, id: last.id } : null };
};

const idOf = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

/**
 * The listings ports kept in memory, with the rules the Postgres adapters must keep too: every
 * write and lock happens inside a unit of work, which undoes all of them when it throws (code
 * numbers included, unlike a real sequence, which tests do not rely on); an update writes only
 * over the version read and keeps the stored photos, tour and agreement, which other modules own;
 * a house is written into an area only while that area is locked; locks last until the unit of
 * work ends. `steps` records the order of locks and writes.
 */
export class InMemoryListingStore {
  state: State = {
    listings: new Map(),
    derived: new Map(),
    history: [],
    audit: [],
    lastCodeNumber: 0,
  };
  readonly areas = new Map<string, PlaceArea>();
  readonly photographers: HousePhotographer[] = [];
  readonly steps: string[] = [];
  /** Areas locked by the open unit of work. */
  readonly locked = new Set<string>();
  usdToIqd = 1500;
  units = { started: 0, undone: 0 };
  #depth = 0;

  readonly transactions: Transactions = {
    run: async (work) => {
      const before = copy(this.state);
      this.#depth += 1;
      if (this.#depth === 1) this.units.started += 1;
      try {
        return await work();
      } catch (error) {
        this.state = before;
        if (this.#depth === 1) this.units.undone += 1;
        throw error;
      } finally {
        this.#depth -= 1;
        if (this.#depth === 0) this.locked.clear();
      }
    },
  };

  #ensureLocked(areaId: string) {
    if (!this.locked.has(areaId)) throw new Error(`area ${areaId} written into without its lock`);
  }

  #inUnit(step: string) {
    if (this.#depth === 0) throw new Error(`${step} outside a unit of work`);
    this.steps.push(step);
  }

  readonly listings: ListingRepository = {
    nextIdentity: () => {
      this.#inUnit('nextIdentity');
      this.state.lastCodeNumber += 1;
      const codeNumber = this.state.lastCodeNumber;
      return Promise.resolve({ id: idOf(codeNumber), codeNumber });
    },
    findById: (id) => Promise.resolve(this.state.listings.get(id) ?? null),
    insert: ({ listing, derived }) => {
      this.#inUnit(`insert ${listing.id}`);
      this.#ensureLocked(listing.areaId);
      this.state.listings.set(listing.id, listing);
      this.state.derived.set(listing.id, derived);
      return Promise.resolve();
    },
    update: ({ listing, derived }, expectedVersion) => {
      this.#inUnit(`update ${listing.id}`);
      const stored = this.state.listings.get(listing.id);
      if (stored?.version !== expectedVersion) return Promise.resolve(false);
      if (listing.areaId !== stored.areaId) this.#ensureLocked(listing.areaId);
      const { photoIds, tourId, ownerAgreementMediaId } = stored;
      this.state.listings.set(listing.id, { ...listing, photoIds, tourId, ownerAgreementMediaId });
      this.state.derived.set(listing.id, derived);
      return Promise.resolve(true);
    },
  };

  readonly listingAreas: ListingAreas = {
    lockForListing: (areaId) => {
      this.#inUnit(`lock area ${areaId}`);
      this.locked.add(areaId);
      return Promise.resolve(this.areas.get(areaId) ?? null);
    },
  };

  #photographer(id: string) {
    return Promise.resolve(this.photographers.find((one) => one.id === id) ?? null);
  }

  readonly housePhotographers: HousePhotographers = {
    lockForHouse: (id) => {
      this.#inUnit(`lock photographer ${id}`);
      return this.#photographer(id);
    },
    find: (id) => this.#photographer(id),
    listAvailable: () => Promise.resolve(this.photographers.filter(canTakeHouses)),
  };

  readonly priceHistory: ListingPriceHistory = {
    append: (entries) => {
      this.#inUnit('price history');
      this.state.history.push(...entries);
      return Promise.resolve();
    },
  };

  readonly auditLog: AuditLogRepository = {
    append: (entry) => {
      this.#inUnit(`audit ${entry.action}`);
      this.state.audit.push(entry);
      return Promise.resolve();
    },
  };

  /** The house's audit entries, newest first; the actor's name is their id. */
  readonly history: ListingHistoryReader = {
    list: (listingId, { keys }, slice) => {
      const rows = this.state.audit
        .map(({ actorId, before, after, at, entityId }, index) => ({
          entityId,
          id: index + 1,
          actor: actorId === null ? null : { id: actorId, name: actorId },
          before,
          after,
          at,
        }))
        .filter(({ entityId }) => entityId === listingId)
        .reverse();
      return Promise.resolve(pageOfRecords(rows, keys, slice));
    },
  };

  /** No photos in memory: the Postgres adapter reads them, and its tests cover them. */
  readonly photos: ListingPhotos = { readyPhotos: () => Promise.resolve(new Map()) };

  /**
   * Reads for the read use cases: every house newest change first (filters and order are the
   * Postgres adapter's, tested there), no photos, and the price history newest first.
   */
  readDependencies(): ListingReadDependencies {
    const firstPage = <T>(items: readonly T[], limit: number) => items.slice(0, limit);
    const photographed = (listing: Listing) => ({ listing, photos: [] });
    return {
      listings: this.listings,
      search: {
        find: (id) => {
          const listing = this.state.listings.get(id);
          return Promise.resolve(listing === undefined ? null : photographed(listing));
        },
        list: (_filter, _order, scope, { limit }) => {
          const all = [...this.state.listings.values()]
            .filter((listing) => scope.kind === 'all' || listing.photographerId === scope.staffId)
            .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
          return Promise.resolve({ items: firstPage(all, limit).map(photographed), next: null });
        },
      },
      priceHistory: {
        list: (listingId, { limit }) => {
          const rows = this.state.history
            .filter((entry) => entry.listingId === listingId)
            .map((entry, index) => ({
              ...entry,
              id: `00000000-0000-7000-8000-${String(index).padStart(12, '0')}`,
            }))
            .reverse();
          return Promise.resolve({ items: firstPage(rows, limit), next: null });
        },
      },
    };
  }

  /** Adds a house as if it were already saved. */
  seed(listing: Listing) {
    this.state.listings.set(listing.id, listing);
    return listing;
  }

  dependencies(now: () => Date): ListingWriteDependencies {
    const clock = { now };
    return {
      listings: this.listings,
      areas: this.listingAreas,
      priceHistory: this.priceHistory,
      exchangeRate: { usdToIqd: () => Promise.resolve(this.usdToIqd) },
      audit: createAuditTrail(this.auditLog, clock),
      transactions: this.transactions,
      clock,
    };
  }
}
