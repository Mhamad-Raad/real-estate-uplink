import { VersionConflictError } from '../../../shared/kernel/errors.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import type { Transactions } from '../../../shared/kernel/transactions.ts';
import type { AuditTrail } from '../../audit/application/audit-trail.ts';
import { privatePrefixOf, publicPrefixOf } from '../domain/image-plan.ts';
import { isPrivateKind, mediaSnapshot, type Media } from '../domain/media.ts';
import { ensureRemovable, ensureRetryable, ensureUploading } from '../domain/media-rules.ts';
import { ensureUploadComplete } from '../domain/upload-rules.ts';
import { ensureCanWork, loadLocked } from './media-access.ts';
import type {
  MediaJobs,
  MediaListings,
  MediaRepository,
  StoredObjects,
  UploadStorage,
} from './ports.ts';

export type MediaWriteDependencies = {
  readonly media: MediaRepository;
  readonly listings: MediaListings;
  readonly storage: UploadStorage;
  readonly jobs: MediaJobs;
  readonly audit: AuditTrail;
  readonly transactions: Transactions;
};

const changed = (media: Media | null) => {
  // Every media write holds the house lock, so a file read under it cannot change meanwhile.
  if (media === null) throw new VersionConflictError('media');
  return media;
};

/**
 * Joins the parts once they are exactly the declared size. When an earlier finish joined them but
 * its write was lost (a timeout, a restart), the whole file is already there: that one counts.
 */
const joinParts = async (storage: UploadStorage, key: string, uploadId: string, bytes: number) => {
  const parts = await storage.listParts(key, uploadId);
  if (parts.length === 0 && (await storage.joinedSize(key)) === bytes) return;
  ensureUploadComplete(bytes, parts);
  await storage.complete(key, uploadId);
};

/**
 * Finishes sending a file: the storage's own list of parts must be exactly the declared size,
 * then the parts are joined, the file goes to `processing` and the worker gets its job. A missing
 * part leaves the upload open, so the browser can send it and finish again.
 */
export const createCompleteUpload =
  ({ media, listings, storage, jobs, audit, transactions }: MediaWriteDependencies) =>
  async (context: StaffContext, mediaId: string): Promise<Media> =>
    transactions.run(async () => {
      const locked = await loadLocked(media, listings, mediaId);
      ensureCanWork(context.actor, locked.media.kind, locked.listing);
      ensureUploading(locked.media);
      const { storageKey, uploadId, bytes } = locked.media;
      if (uploadId === null || bytes === null) throw new Error('An upload has no upload id');
      await joinParts(storage, storageKey, uploadId, bytes);
      const processing = changed(
        await media.changeStatus(mediaId, 'uploading', { status: 'processing' }),
      );
      await jobs.process(mediaId);
      await audit.recordStaffWrite(context, {
        action: 'media.upload.complete',
        entity: 'media',
        entityId: mediaId,
        before: mediaSnapshot(locked.media),
        after: mediaSnapshot(processing),
      });
      return processing;
    });

/** Sends a file the worker kept failing on back to the worker. */
export const createRetryMedia =
  ({ media, listings, jobs, audit, transactions }: MediaWriteDependencies) =>
  async (context: StaffContext, mediaId: string): Promise<Media> =>
    transactions.run(async () => {
      const locked = await loadLocked(media, listings, mediaId);
      ensureCanWork(context.actor, locked.media.kind, locked.listing);
      ensureRetryable(locked.media);
      const processing = changed(
        await media.changeStatus(mediaId, 'failed', { status: 'processing' }),
      );
      await jobs.process(mediaId);
      await audit.recordStaffWrite(context, {
        action: 'media.retry',
        entity: 'media',
        entityId: mediaId,
        before: mediaSnapshot(locked.media),
        after: mediaSnapshot(processing),
      });
      return processing;
    });

/**
 * Everything stored for a file: the upload, its parts, and what the worker wrote. The worker's
 * files go by folder, so ones it wrote without getting to record them go too.
 */
export const storedObjectsOf = (media: Media): StoredObjects => ({
  privateKeys: [media.storageKey],
  privatePrefixes: isPrivateKind(media.kind) ? [privatePrefixOf(media.id)] : [],
  publicPrefixes: isPrivateKind(media.kind) ? [] : [publicPrefixOf(media.id)],
  uploads: media.uploadId === null ? [] : [{ key: media.storageKey, uploadId: media.uploadId }],
});

/**
 * Removes a file and, once that commits, its stored files. The current agreement, a room in the
 * tour and the last five photos of a house on the market stay.
 */
export const createRemoveMedia =
  ({ media, listings, jobs, audit, transactions }: MediaWriteDependencies) =>
  async (context: StaffContext, mediaId: string): Promise<void> =>
    transactions.run(async () => {
      const locked = await loadLocked(media, listings, mediaId);
      ensureCanWork(context.actor, locked.media.kind, locked.listing);
      const files = await media.listByListing(locked.listing.id);
      ensureRemovable(locked.media, {
        listingStatus: locked.listing.status,
        isCurrentAgreement: locked.listing.ownerAgreementMediaId === mediaId,
        isInTour: await media.isInTour(mediaId),
        readyPhotos: files.filter((file) => file.kind === 'photo' && file.status === 'ready')
          .length,
      });
      await media.remove(mediaId);
      await jobs.purge(storedObjectsOf(locked.media));
      await audit.recordStaffWrite(context, {
        action: 'media.remove',
        entity: 'media',
        entityId: mediaId,
        before: mediaSnapshot(locked.media),
        after: null,
      });
    });
