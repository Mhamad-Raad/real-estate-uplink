import { NotFoundError, VersionConflictError } from '../../../shared/kernel/errors.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import type { Transactions } from '../../../shared/kernel/transactions.ts';
import type { AuditTrail } from '../../audit/application/audit-trail.ts';
import type { Media } from '../domain/media.ts';
import { ensureCompleteOrder } from '../domain/media-rules.ts';
import { ensureCanWork } from './media-access.ts';
import type { MediaListings, MediaRepository } from './ports.ts';

export type PhotoOrderDependencies = {
  readonly media: MediaRepository;
  readonly listings: MediaListings;
  readonly audit: AuditTrail;
  readonly transactions: Transactions;
};

export type PhotoOrderInput = {
  readonly listingId: string;
  readonly version: number;
  readonly photoIds: readonly string[];
};

export type PhotoOrderResult = {
  readonly listingId: string;
  readonly version: number;
  readonly photos: readonly Media[];
};

const readyPhotosOf = (files: readonly Media[]) =>
  files.filter((file) => file.kind === 'photo' && file.status === 'ready');

/**
 * Puts the house's ready photos in a new order; the first is the cover. Sends the house version
 * read, like every house write: the media trigger moves it on with each change of a photo.
 */
export const createReorderPhotos =
  ({ media, listings, audit, transactions }: PhotoOrderDependencies) =>
  async (context: StaffContext, input: PhotoOrderInput): Promise<PhotoOrderResult> =>
    transactions.run(async () => {
      const listing = await listings.lockForMedia(input.listingId);
      if (listing === null) throw new NotFoundError('listing');
      ensureCanWork(context.actor, 'photo', listing);
      if ((await listings.versionOf(input.listingId)) !== input.version) {
        throw new VersionConflictError('listing');
      }
      const before = readyPhotosOf(await media.listByListing(input.listingId));
      ensureCompleteOrder(
        input.photoIds,
        before.map((photo) => photo.id),
      );
      const unchanged = before.every((photo, index) => input.photoIds[index] === photo.id);
      if (!unchanged) {
        await media.setPhotoOrder(input.listingId, input.photoIds);
        await audit.recordStaffWrite(context, {
          action: 'media.reorder',
          entity: 'listing',
          entityId: input.listingId,
          before: { photoIds: before.map((photo) => photo.id) },
          after: { photoIds: [...input.photoIds] },
        });
      }
      return {
        listingId: input.listingId,
        version: await listings.versionOf(input.listingId),
        photos: readyPhotosOf(await media.listByListing(input.listingId)),
      };
    });
