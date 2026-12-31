import { VersionConflictError } from '../../../shared/kernel/errors.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import type { Transactions } from '../../../shared/kernel/transactions.ts';
import type { AuditTrail } from '../../audit/application/audit-trail.ts';
import { privatePrefixOf, publicPrefixOf } from '../domain/image-plan.ts';
import { isPrivateKind, mediaSnapshot, type Media } from '../domain/media.ts';
import {
  ensureRemovable,
  ensureRetryable,
  ensureUploading,
  isShownPhoto,
} from '../domain/media-rules.ts';
import { ensureUploadComplete } from '../domain/upload-rules.ts';
import { ensureCanWork, loadLocked } from './media-access.ts';
import type {
  MediaJobs,
  MediaListings,
  MediaRepository,
  StoredObjects,
  UploadStorage,
} from './ports.ts';
import { openUploadOf, sentParts } from './upload-parts.ts';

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

/** The file and its house, locked, when this member may finish sending it. */
const lockUnfinished = async (
  { media, listings }: MediaWriteDependencies,
  context: StaffContext,
  mediaId: string,
) => {
  const locked = await loadLocked(media, listings, mediaId);
  ensureCanWork(context.actor, locked.media.kind, locked.listing);
  ensureUploading(locked.media);
  return locked.media;
};

/** Under the house lock: the joined file goes to `processing` and the worker gets its job. */
const queueJoined = (dependencies: MediaWriteDependencies, context: StaffContext, id: string) =>
  dependencies.transactions.run(async () => {
    const { media, jobs, audit } = dependencies;
    const before = await lockUnfinished(dependencies, context, id);
    const processing = changed(await media.changeStatus(id, 'uploading', { status: 'processing' }));
    await jobs.process(processing);
    await audit.recordStaffWrite(context, {
      action: 'media.upload.complete',
      entity: 'media',
      entityId: id,
      before: mediaSnapshot(before),
      after: mediaSnapshot(processing),
    });
    return processing;
  });

/**
 * Finishes sending a file: the storage's own list of parts must be exactly the declared size,
 * then the parts are joined, the file goes to `processing` and the worker gets its job. A missing
 * part leaves the upload open, so the browser can send it and finish again. The storage is asked
 * between two short units of work, never inside one; everything is checked again in the second.
 */
export const createCompleteUpload =
  (dependencies: MediaWriteDependencies) =>
  async (context: StaffContext, mediaId: string): Promise<Media> => {
    const { storage, transactions } = dependencies;
    const unfinished = await transactions.run(() => lockUnfinished(dependencies, context, mediaId));
    const upload = openUploadOf(unfinished);
    const parts = await sentParts(storage, upload);
    if (parts !== 'joined') {
      ensureUploadComplete(upload.bytes, parts);
      await storage.complete(upload.key, upload.uploadId);
    }
    return queueJoined(dependencies, context, mediaId);
  };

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
      await jobs.process(processing);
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
const storedObjectsOf = (media: Media): StoredObjects => ({
  privateKeys: [media.storageKey],
  privatePrefixes: isPrivateKind(media.kind) ? [privatePrefixOf(media.id)] : [],
  publicPrefixes: isPrivateKind(media.kind) ? [] : [publicPrefixOf(media.id)],
  uploads: media.uploadId === null ? [] : [{ key: media.storageKey, uploadId: media.uploadId }],
});

/**
 * How long files customers may have seen stay once nothing uses them: an app or a cache that still
 * shows the earlier tour goes on working.
 */
export const KEEP_SEEN_SECONDS = 24 * 60 * 60;

/** Longer than a finish and a join it stopped waiting for can still take. */
const LATE_JOIN_SECONDS = 10 * 60;

/**
 * Clears everything stored for a removed file once the removal commits. An unfinished upload is
 * cleared a little later: a finish may be joining its parts now, even after our wait for it ran
 * out, and the joined file would land after an immediate clean-up with nothing pointing at it.
 * `keepSeconds`: how long what is stored must stay, for apps that may still show it.
 */
export const purgeRemoved = (jobs: MediaJobs, removed: Media, keepSeconds = 0) => {
  const wait = Math.max(keepSeconds, removed.status === 'uploading' ? LATE_JOIN_SECONDS : 0);
  return wait === 0
    ? jobs.purge(storedObjectsOf(removed))
    : jobs.purge(storedObjectsOf(removed), wait);
};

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
        shownPhotos: files.filter(isShownPhoto).length,
      });
      await media.remove(mediaId);
      await purgeRemoved(jobs, locked.media);
      await audit.recordStaffWrite(context, {
        action: 'media.remove',
        entity: 'media',
        entityId: mediaId,
        before: mediaSnapshot(locked.media),
        after: null,
      });
    });
