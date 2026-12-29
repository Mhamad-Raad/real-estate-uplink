import { listings, media, tours } from '@uplink/db';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { ListingPhoto, PhotographedListing } from '../application/read-ports.ts';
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

type ReadyPhotos = { readonly ids: string[]; readonly photos: ListingPhoto[] };

/**
 * Ready public photos of houses, in order, in one query: every id (what publishing counts) and the
 * photos staff see. A ready photo always has its size and variants (the worker writes them before
 * it sets `ready`); one without is left out of the photos, not shown broken.
 */
export const readyPhotosOf = async (executor: Executor, listingIds: readonly string[]) => {
  const byListing = new Map<string, ReadyPhotos>(
    listingIds.map((id) => [id, { ids: [], photos: [] }]),
  );
  if (listingIds.length === 0) return byListing;
  const rows = await executor
    .select({
      id: media.id,
      listingId: media.listingId,
      width: media.width,
      height: media.height,
      placeholder: media.placeholder,
      variants: media.variants,
    })
    .from(media)
    .where(
      and(
        inArray(media.listingId, [...listingIds]),
        eq(media.kind, 'photo'),
        eq(media.isPrivate, false),
        eq(media.status, 'ready'),
      ),
    )
    .orderBy(asc(media.sortOrder), asc(media.id));
  for (const { id, listingId, width, height, placeholder, variants } of rows) {
    const ready = listingId === null ? undefined : byListing.get(listingId);
    if (ready === undefined) continue;
    ready.ids.push(id);
    if (width === null || height === null || variants === null || variants.length === 0) continue;
    const sizes = variants.map(({ width: variantWidth, key }) => ({ width: variantWidth, key }));
    ready.photos.push({ id, width, height, placeholder, variants: sizes });
  }
  return byListing;
};

/** Houses of selected rows, in the same order, with their ready photos (one query for all). */
export const photographedListingsOf = async (
  executor: Executor,
  selected: readonly Selected[],
): Promise<PhotographedListing[]> => {
  const ready = await readyPhotosOf(
    executor,
    selected.map(({ row }) => row.id),
  );
  return selected.map(({ row, tourId, agreementStatus }) => {
    const photos = ready.get(row.id) ?? { ids: [], photos: [] };
    const listing = listingOf(row, {
      photoIds: photos.ids,
      tourId,
      // An agreement counts only once its document is ready.
      ownerAgreementMediaId: agreementStatus === 'ready' ? row.ownerAgreementMediaId : null,
    });
    return { listing, photos: photos.photos };
  });
};

/** Houses of selected rows, for the write use cases. */
export const listingsOf = async (executor: Executor, selected: readonly Selected[]) =>
  (await photographedListingsOf(executor, selected)).map(({ listing }) => listing);
