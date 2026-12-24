import { listings, media, tours } from '@uplink/db';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { Listing } from '../domain/listing.ts';
import { listingOf } from './listing-columns.ts';

/** The house's agreement document, read beside the row to see whether it is ready. */
export const agreement = alias(media, 'agreement');

/** What a house read selects: its row, its tour, and whether its agreement is ready. */
export const listingSelection = {
  row: listings,
  tourId: tours.id,
  agreementStatus: agreement.status,
};

/** Joins for `listingSelection`: the tour on the house, and its agreement document. */
export const tourOfListing = eq(tours.listingId, listings.id);
export const agreementOfListing = eq(agreement.id, listings.ownerAgreementMediaId);

type Selected = {
  readonly row: typeof listings.$inferSelect;
  readonly tourId: string | null;
  readonly agreementStatus: (typeof media.$inferSelect)['status'] | null;
};

/** Ready photos only, in their order: what publishing counts and customers see. */
const readyPhotoIds = async (executor: Executor, listingIds: readonly string[]) => {
  const byListing = new Map<string, string[]>(listingIds.map((id) => [id, []]));
  if (listingIds.length === 0) return byListing;
  const rows = await executor
    .select({ id: media.id, listingId: media.listingId })
    .from(media)
    .where(
      and(
        inArray(media.listingId, [...listingIds]),
        eq(media.kind, 'photo'),
        eq(media.status, 'ready'),
      ),
    )
    .orderBy(asc(media.sortOrder), asc(media.id));
  for (const { id, listingId } of rows) {
    if (listingId !== null) byListing.get(listingId)?.push(id);
  }
  return byListing;
};

/** Houses of selected rows, in the same order, with their ready photos (one query for all). */
export const listingsOf = async (
  executor: Executor,
  selected: readonly Selected[],
): Promise<Listing[]> => {
  const photos = await readyPhotoIds(
    executor,
    selected.map(({ row }) => row.id),
  );
  return selected.map(({ row, tourId, agreementStatus }) =>
    listingOf(row, {
      photoIds: photos.get(row.id) ?? [],
      tourId,
      // An agreement counts only once its document is ready.
      ownerAgreementMediaId: agreementStatus === 'ready' ? row.ownerAgreementMediaId : null,
    }),
  );
};
