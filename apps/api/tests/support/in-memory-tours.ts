import type {
  TourImportRepository,
  TourRepository,
} from '../../src/modules/tours/application/ports.ts';
import type { ImportRoom, TourImport } from '../../src/modules/tours/domain/tour-import.ts';
import type { Tour } from '../../src/modules/tours/domain/tour.ts';
import type { InMemoryMediaStore } from './in-memory-media.ts';

type StoredImport = Omit<TourImport, 'rooms'> & {
  readonly rooms: readonly (Omit<ImportRoom, 'file'> & { readonly mediaId: string | null })[];
};

/**
 * The tour ports in memory, beside the media store: the same unit of work undoes both, and a write
 * needs its house locked first. A room whose file is gone is empty again, as in the database.
 */
export class InMemoryTourStore {
  readonly #media: InMemoryMediaStore;
  readonly #tours = new Map<string, Tour>();
  readonly #imports = new Map<string, StoredImport>();
  #ids = 0;
  now: () => Date;

  constructor(media: InMemoryMediaStore, now: () => Date) {
    this.#media = media;
    this.now = now;
    media.alsoUndo(() => {
      const tours = new Map(this.#tours);
      const imports = new Map(this.#imports);
      return () => {
        this.#restore(this.#tours, tours);
        this.#restore(this.#imports, imports);
      };
    });
  }

  #restore<Value>(current: Map<string, Value>, before: ReadonlyMap<string, Value>) {
    current.clear();
    for (const [key, value] of before) current.set(key, value);
  }

  #newId() {
    this.#ids += 1;
    return `00000000-0000-7000-9000-${this.#ids.toString(16).padStart(12, '0')}`;
  }

  #ensureLocked(listingId: string) {
    if (!this.#media.locked.has(listingId)) throw new Error('A tour write before the house lock');
  }

  readonly tours: TourRepository = {
    findByListing: (listingId) => Promise.resolve(this.#tours.get(listingId) ?? null),
    create: (listingId, draft) =>
      this.tours.save({
        ...draft,
        id: this.#newId(),
        listingId,
        version: 1,
        published: null,
        publishedAt: null,
        updatedAt: this.now(),
      }),
    save: (tour) => {
      this.#ensureLocked(tour.listingId);
      const saved = { ...tour, updatedAt: this.now() };
      this.#tours.set(tour.listingId, saved);
      return Promise.resolve(saved);
    },
  };

  #present({ rooms, ...stored }: StoredImport): TourImport {
    return {
      ...stored,
      rooms: rooms.map(({ mediaId, ...room }) => {
        const file = mediaId === null ? undefined : this.#media.file(mediaId);
        if (file === undefined) return { ...room, file: null };
        const { id, status, failure, variants, tiles } = file;
        const base = variants[0];
        const images = base === undefined || tiles === null ? null : { baseKey: base.key, tiles };
        return { ...room, file: { id, status, failure, images } };
      }),
    };
  }

  #stored(id: string) {
    const found = [...this.#imports.values()].find((item) => item.id === id);
    if (found === undefined) throw new Error(`No import ${id}`);
    return found;
  }

  #write(id: string, changes: Partial<StoredImport>) {
    const current = this.#stored(id);
    this.#ensureLocked(current.listingId);
    const changed = { ...current, ...changes, updatedAt: this.now() };
    this.#imports.set(current.listingId, changed);
    return changed;
  }

  readonly imports: TourImportRepository = {
    findByListing: (listingId) => {
      const found = this.#imports.get(listingId);
      return Promise.resolve(found === undefined ? null : this.#present(found));
    },
    findById: (id) => {
      const found = [...this.#imports.values()].find((item) => item.id === id);
      return Promise.resolve(found === undefined ? null : this.#present(found));
    },
    start: (listingId, folder) => {
      this.#ensureLocked(listingId);
      const started: StoredImport = {
        id: this.#newId(),
        listingId,
        status: 'running',
        folderHash: folder.hash,
        startSceneKey: folder.startSceneKey,
        rooms: folder.rooms.map((room) => ({ ...room, id: this.#newId(), mediaId: null })),
        startedAt: this.now(),
        updatedAt: this.now(),
      };
      this.#imports.set(listingId, started);
      return Promise.resolve(this.#present(started));
    },
    setRoomFile: (importId, roomId, mediaId) => {
      const { rooms } = this.#stored(importId);
      this.#write(importId, {
        rooms: rooms.map((room) => (room.id === roomId ? { ...room, mediaId } : room)),
      });
      return Promise.resolve();
    },
    touch: (id) => {
      this.#write(id, {});
      return Promise.resolve();
    },
    end: (id, status) => Promise.resolve(this.#present(this.#write(id, { status, rooms: [] }))),
    factsOf: (mediaId) => {
      const rooms = [...this.#imports.values()].flatMap((item) => item.rooms);
      const room = rooms.find((item) => item.mediaId === mediaId);
      if (room === undefined) return Promise.resolve(null);
      const { faceSize, tileSize, overlap } = room;
      return Promise.resolve({ faceSize, tileSize, overlap });
    },
    findIdle: (before, limit) =>
      Promise.resolve(
        [...this.#imports.values()]
          .filter(({ status, updatedAt }) => status === 'running' && updatedAt < before)
          .slice(0, limit),
      ),
  };
}
