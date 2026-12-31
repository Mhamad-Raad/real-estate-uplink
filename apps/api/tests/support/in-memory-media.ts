import { createAuditTrail } from '../../src/modules/audit/application/audit-trail.ts';
import type { AuditEntry } from '../../src/modules/audit/domain/audit-entry.ts';
import type {
  MediaJobs,
  MediaListing,
  MediaListings,
  MediaRepository,
  StoredObjects,
} from '../../src/modules/media/application/ports.ts';
import type { Media } from '../../src/modules/media/domain/media.ts';
import type { Transactions } from '../../src/shared/kernel/transactions.ts';
import { MEDIA_AT } from './media-fixtures.ts';

export type StoredListing = MediaListing & {
  readonly version: number;
  readonly deleted: boolean;
};
export type SentJob =
  | { readonly name: 'process'; readonly mediaId: string }
  | { readonly name: 'purge'; readonly objects: StoredObjects; readonly afterSeconds?: number };

type State = {
  listings: Map<string, StoredListing>;
  media: Map<string, Media>;
  jobs: SentJob[];
  audit: AuditEntry[];
};

const copy = (state: State): State => ({
  listings: new Map(state.listings),
  media: new Map(state.media),
  jobs: [...state.jobs],
  audit: [...state.audit],
});

const KIND_ORDER = { photo: 0, panorama: 1, document: 2 } as const;

/**
 * The media ports in memory, with the rules the Postgres adapters keep: every write happens in a
 * unit of work that undoes all of it (jobs and audit entries too) when it throws; a media write
 * needs its house locked first; and, like the database trigger, a media change house reads can
 * see moves its house's version on by one: a ready status before or after, a new order, or the
 * delete of a ready file. Uploads, processing and failures of files never ready do not.
 */
export class InMemoryMediaStore {
  state: State = { listings: new Map(), media: new Map(), jobs: [], audit: [] };
  readonly locked = new Set<string>();
  readonly steps: string[] = [];
  #ids = 0;
  #depth = 0;
  readonly #others: (() => () => void)[] = [];

  /** Has units of work undo another store too: `keep` remembers it and answers how to go back. */
  alsoUndo(keep: () => () => void) {
    this.#others.push(keep);
  }

  readonly transactions: Transactions = {
    run: async (work) => {
      const before = copy(this.state);
      const undoOthers = this.#others.map((keep) => keep());
      this.#depth += 1;
      try {
        return await work();
      } catch (error) {
        this.state = before;
        for (const undo of undoOthers) undo();
        throw error;
      } finally {
        this.#depth -= 1;
        if (this.#depth === 0) this.locked.clear();
      }
    },
  };

  readonly isInUnitOfWork = () => this.#depth > 0;

  /** The database's clock, for when a file last changed. */
  now = () => MEDIA_AT;

  /** Set to make every audit entry fail, as when the database refuses it. */
  failAudit = false;

  readonly audit = createAuditTrail(
    {
      append: (entry) => {
        if (this.failAudit) return Promise.reject(new Error('audit is down'));
        this.state.audit.push(entry);
        return Promise.resolve();
      },
    },
    { now: () => MEDIA_AT },
  );

  addListing(listing: Partial<StoredListing> & { readonly id: string }) {
    this.state.listings.set(listing.id, {
      status: 'draft',
      photographerId: null,
      ownerAgreementMediaId: null,
      version: 1,
      deleted: false,
      ...listing,
    });
  }

  addMedia(media: Media) {
    this.state.media.set(media.id, media);
  }

  listing(id: string) {
    const listing = this.state.listings.get(id);
    if (listing === undefined) throw new Error(`No listing ${id}`);
    return listing;
  }

  file(id: string) {
    return this.state.media.get(id);
  }

  #live(id: string, deletedToo: boolean) {
    const listing = this.state.listings.get(id);
    return listing === undefined || (listing.deleted && !deletedToo) ? null : listing;
  }

  /** `seen`: whether house reads can see the change, so the trigger bumps the version. */
  #write(listingId: string, step: string, seen: boolean) {
    if (this.#depth === 0) throw new Error(`${step} outside a unit of work`);
    if (!this.locked.has(listingId)) throw new Error(`${step} before the house was locked`);
    this.steps.push(step);
    if (!seen) return;
    const listing = this.listing(listingId);
    this.state.listings.set(listingId, { ...listing, version: listing.version + 1 });
  }

  readonly listings: MediaListings = {
    find: (id) => Promise.resolve(this.#live(id, false)),
    lockForMedia: (id, options) => {
      if (this.#depth === 0) throw new Error('lock outside a unit of work');
      const listing = this.#live(id, options?.deleted ?? false);
      if (listing !== null) {
        this.locked.add(id);
        this.steps.push(`lock ${id}`);
      }
      return Promise.resolve(listing);
    },
    versionOf: (id) => Promise.resolve(this.listing(id).version),
    setAgreement: (id, mediaId) => {
      if (!this.locked.has(id)) throw new Error('agreement set before the house was locked');
      const listing = this.listing(id);
      this.state.listings.set(id, {
        ...listing,
        ownerAgreementMediaId: mediaId,
        version: listing.version + 1,
      });
      return Promise.resolve();
    },
  };

  readonly media: MediaRepository = {
    newId: () => {
      this.#ids += 1;
      return Promise.resolve(`00000000-0000-7000-8000-${this.#ids.toString(16).padStart(12, 'f')}`);
    },
    findById: (id) => Promise.resolve(this.state.media.get(id) ?? null),
    listByListing: (listingId) =>
      Promise.resolve(
        [...this.state.media.values()]
          .filter((media) => media.listingId === listingId)
          .sort(
            (a, b) =>
              KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
              a.sortOrder - b.sortOrder ||
              a.id.localeCompare(b.id),
          ),
      ),
    countActive: (listingId, kind) =>
      Promise.resolve(
        [...this.state.media.values()].filter(
          (media) =>
            media.listingId === listingId && media.kind === kind && media.status !== 'failed',
        ).length,
      ),
    nextSortOrder: (listingId, kind) => {
      const orders = [...this.state.media.values()]
        .filter((media) => media.listingId === listingId && media.kind === kind)
        .map((media) => media.sortOrder);
      return Promise.resolve(orders.length === 0 ? 0 : Math.max(...orders) + 1);
    },
    insert: (media) => {
      this.#write(media.listingId, `insert ${media.id}`, false);
      const row: Media = {
        ...media,
        status: 'uploading',
        failure: null,
        width: null,
        height: null,
        placeholder: null,
        variants: [],
        tiles: null,
        documentKey: null,
        checksum: null,
        createdAt: MEDIA_AT,
        updatedAt: this.now(),
      };
      this.state.media.set(media.id, row);
      return Promise.resolve(row);
    },
    changeStatus: (id, from, change) => {
      const current = this.state.media.get(id);
      if (current?.status !== from) return Promise.resolve(null);
      this.#write(
        current.listingId,
        `${change.status} ${id}`,
        from === 'ready' || change.status === 'ready',
      );
      const updated: Media = {
        ...current,
        ...change,
        failure: change.status === 'failed' ? change.failure : null,
        uploadId: change.status === 'processing' ? null : current.uploadId,
        updatedAt: this.now(),
      };
      this.state.media.set(id, updated);
      return Promise.resolve(updated);
    },
    setPhotoOrder: (listingId, photoIds) => {
      photoIds.forEach((id, sortOrder) => {
        const current = this.state.media.get(id);
        if (current?.listingId !== listingId) throw new Error(`Not a photo of ${listingId}`);
        this.#write(listingId, `order ${id}`, current.sortOrder !== sortOrder);
        this.state.media.set(id, { ...current, sortOrder });
      });
      return Promise.resolve();
    },
    remove: (id) => {
      const current = this.state.media.get(id);
      if (current === undefined) return Promise.resolve();
      this.#write(current.listingId, `remove ${id}`, current.status === 'ready');
      this.state.media.delete(id);
      return Promise.resolve();
    },
    isInTour: (id) => Promise.resolve(this.inTour.has(id)),
    findAbandoned: (before, limit) =>
      Promise.resolve(
        [...this.state.media.values()]
          .filter((media) => media.status === 'uploading' && media.createdAt < before)
          .slice(0, limit),
      ),
  };

  /** Rooms the tours module uses. */
  readonly inTour = new Set<string>();

  readonly jobs: MediaJobs = {
    process: ({ id: mediaId }) => {
      this.state.jobs.push({ name: 'process', mediaId });
      return Promise.resolve();
    },
    purge: (objects, afterSeconds) => {
      const delay = afterSeconds === undefined ? {} : { afterSeconds };
      this.state.jobs.push({ name: 'purge', objects, ...delay });
      return Promise.resolve();
    },
  };
}
