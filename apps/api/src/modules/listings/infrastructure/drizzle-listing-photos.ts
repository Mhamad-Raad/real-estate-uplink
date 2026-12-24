import { media } from '@uplink/db';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { ListingPhoto, ListingPhotos } from '../application/read-ports.ts';

/**
 * Ready photos with their sizes, in order. A ready photo always has its size and variants (the
 * worker writes them before it sets `ready`); one without is left out, not shown broken.
 */
export const createDrizzleListingPhotos = (executor: () => Executor): ListingPhotos => ({
  readyPhotos: async (listingIds) => {
    const byListing = new Map<string, ListingPhoto[]>(listingIds.map((id) => [id, []]));
    if (listingIds.length === 0) return byListing;
    const rows = await executor()
      .select()
      .from(media)
      .where(
        and(
          inArray(media.listingId, [...listingIds]),
          eq(media.kind, 'photo'),
          eq(media.status, 'ready'),
        ),
      )
      .orderBy(asc(media.sortOrder), asc(media.id));
    for (const row of rows) {
      const { listingId, width, height, variants } = row;
      if (listingId === null || width === null || height === null) continue;
      if (variants === null || variants.length === 0) continue;
      byListing.get(listingId)?.push({
        id: row.id,
        width,
        height,
        placeholder: row.placeholder,
        variants: variants.map(({ width: variantWidth, key }) => ({ width: variantWidth, key })),
      });
    }
    return byListing;
  },
});
