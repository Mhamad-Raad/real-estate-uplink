import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { ListingPhoto, ListingPhotos } from '../application/read-ports.ts';
import { readyPhotosOf } from './listing-reads.ts';

/** Ready photos with their sizes, in order, for the answer to a write. */
export const createDrizzleListingPhotos = (executor: () => Executor): ListingPhotos => ({
  readyPhotos: async (listingIds) => {
    const ready = await readyPhotosOf(executor(), listingIds);
    return new Map<string, readonly ListingPhoto[]>(
      [...ready].map(([id, { photos }]) => [id, photos]),
    );
  },
});
