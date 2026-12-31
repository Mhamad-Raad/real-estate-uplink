import type { Clock } from '../../../shared/kernel/clock.ts';
import { describeError } from '../../../shared/kernel/describe-error.ts';
import type { Logger } from '../../../shared/kernel/logger.ts';
import type { Transactions } from '../../../shared/kernel/transactions.ts';
import type { AuditTrail } from '../../audit/application/audit-trail.ts';
import { ensureRealType, MAGIC_BYTES } from '../domain/file-type.ts';
import { MediaRejection } from '../domain/media-errors.ts';
import { replacesAgreement } from '../domain/media-rules.ts';
import { mediaSnapshot, ROOM_PACK_TYPE, type Media, type MediaFailure } from '../domain/media.ts';
import { privatePrefixOf, publicPrefixOf } from '../domain/image-plan.ts';
import { ABANDONED_AFTER_SECONDS, UPLOAD_LIMITS } from '../domain/upload-rules.ts';
import type {
  ImageProcessor,
  MediaFiles,
  MediaJobs,
  MediaListings,
  MediaRepository,
  RawFile,
  ReadyChanges,
  RoomPacks,
  StoredObjects,
  UploadStorage,
} from './ports.ts';
import { renderMedia, renderRoomPack } from './render-media.ts';
import { KEEP_SEEN_SECONDS, purgeRemoved } from './staff-media-writes.ts';

export type MediaJobDependencies = {
  readonly media: MediaRepository;
  readonly listings: MediaListings;
  readonly files: MediaFiles;
  readonly images: ImageProcessor;
  readonly storage: UploadStorage;
  readonly jobs: MediaJobs;
  readonly audit: AuditTrail;
  readonly transactions: Transactions;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly roomPacks: RoomPacks;
};

const NOTHING: StoredObjects = {
  privateKeys: [],
  privatePrefixes: [],
  publicPrefixes: [],
  uploads: [],
};

/**
 * Clears what the worker wrote for a file that was removed meanwhile. A job can come twice, the
 * second time after its room was published and replaced: customers may have that room open, so its
 * public files stay as long as any they have seen. Each clean-up is a job of its own, so this one
 * neither delays nor hurries the one the removal sent.
 */
const purgeWritten = async ({ jobs }: MediaJobDependencies, mediaId: string) => {
  await jobs.purge({ ...NOTHING, privatePrefixes: [privatePrefixOf(mediaId)] });
  await jobs.purge({ ...NOTHING, publicPrefixes: [publicPrefixOf(mediaId)] }, KEEP_SEEN_SECONDS);
};

/**
 * For a file that was not there to be moved on: clears what this run wrote when it was removed. When
 * another run of the same job finished first (the queue delivers at least once), its files are these
 * very files, under the same content-hashed keys, so they stay.
 */
const purgeIfRemoved = async (dependencies: MediaJobDependencies, mediaId: string) => {
  if ((await dependencies.media.findById(mediaId)) === null) {
    await purgeWritten(dependencies, mediaId);
  }
};

/** Under the house lock, moves a file still `processing` on, or answers null when it is not. */
const settle = async (
  { media, listings, audit }: MediaJobDependencies,
  current: Media,
  change: Parameters<MediaRepository['changeStatus']>[2],
) => {
  const listing = await listings.lockForMedia(current.listingId, { deleted: true });
  if (listing === null) return null;
  const updated = await media.changeStatus(current.id, 'processing', change);
  if (updated === null) return null;
  await audit.recordSystemWrite({
    action: updated.status === 'ready' ? 'media.ready' : 'media.failed',
    entity: 'media',
    entityId: updated.id,
    before: mediaSnapshot(current),
    after: mediaSnapshot(updated),
  });
  return { listing, updated };
};

const finishReady = async (
  dependencies: MediaJobDependencies,
  current: Media,
  ready: ReadyChanges,
) =>
  dependencies.transactions.run(async () => {
    const settled = await settle(dependencies, current, { status: 'ready', ...ready });
    const { jobs, listings, audit, media } = dependencies;
    if (settled === null) {
      await purgeIfRemoved(dependencies, current.id);
      return;
    }
    // The upload still holds the camera's metadata (location included): it goes now.
    await jobs.purge({ ...NOTHING, privateKeys: [current.storageKey] });
    if (current.contentType === ROOM_PACK_TYPE) {
      await dependencies.roomPacks.roomReady(current.listingId);
    }
    if (current.kind !== 'document') return;
    const currentId = settled.listing.ownerAgreementMediaId;
    const agreement = currentId === null ? null : await media.findById(currentId);
    if (!replacesAgreement(settled.updated, agreement)) return;
    await listings.setAgreement(current.listingId, current.id);
    await audit.recordSystemWrite({
      action: 'listing.agreement.replace',
      entity: 'listing',
      entityId: current.listingId,
      before: { ownerAgreementMediaId: settled.listing.ownerAgreementMediaId },
      after: { ownerAgreementMediaId: current.id },
    });
  });

/** Checks the file is what it was said to be, then renders what its kind shows. */
const render = async (
  dependencies: MediaJobDependencies,
  current: Media,
  raw: RawFile,
): Promise<ReadyChanges> => {
  if (current.contentType === null) throw new MediaRejection('type_not_allowed');
  const type = ensureRealType(
    raw.bytes.subarray(0, MAGIC_BYTES),
    current.contentType,
    current.kind,
  );
  if (type !== ROOM_PACK_TYPE) return renderMedia(dependencies, current, raw, type);
  const facts = await dependencies.roomPacks.factsOf(current.id);
  // Its import ended while the pack was on its way; the file goes with it.
  if (facts === null) throw new MediaRejection('type_not_allowed');
  return renderRoomPack(dependencies, current, raw, facts);
};

const fail = async (
  dependencies: MediaJobDependencies,
  current: Media,
  failure: MediaFailure,
  keepUpload: boolean,
) =>
  dependencies.transactions.run(async () => {
    const settled = await settle(dependencies, current, { status: 'failed', failure });
    if (settled === null) {
      await purgeIfRemoved(dependencies, current.id);
      return;
    }
    // A refused file is never tried again, so its upload goes; one that may be retried stays.
    if (!keepUpload) {
      await dependencies.jobs.purge({ ...NOTHING, privateKeys: [current.storageKey] });
    }
  });

/**
 * The worker's job for one file: checks its real type by its first bytes, re-encodes it with no
 * metadata, writes what its kind shows and marks it ready. A file refused for what it is fails at
 * once; any other error is thrown, so the queue tries again with a growing delay.
 */
export const createProcessMedia =
  (dependencies: MediaJobDependencies) =>
  async (mediaId: string): Promise<void> => {
    const current = await dependencies.media.findById(mediaId);
    // Removed: an attempt that stopped halfway may have left files nothing points at.
    if (current === null) {
      await dependencies.transactions.run(() => purgeWritten(dependencies, mediaId));
      return;
    }
    // Already done, or sent twice: nothing to do.
    if (current.status !== 'processing') return;
    try {
      const raw = await dependencies.files.readRaw(
        current.storageKey,
        UPLOAD_LIMITS[current.kind].maxBytes,
      );
      await finishReady(dependencies, current, await render(dependencies, current, raw));
    } catch (error) {
      if (!(error instanceof MediaRejection)) throw error;
      const { failure, cause } = error;
      const reason = cause === undefined ? {} : { cause: describeError(cause) };
      dependencies.logger.warn(
        { mediaId, kind: current.kind, failure, ...reason },
        'media refused',
      );
      await fail(dependencies, current, failure, false);
    }
  };

/**
 * The queue gave up on a file after its last retry: it fails, and staff can try it again. When the
 * file was removed meanwhile, what an attempt that was cut off wrote goes.
 */
export const createFailMedia =
  (dependencies: MediaJobDependencies) =>
  async (mediaId: string): Promise<void> => {
    const current = await dependencies.media.findById(mediaId);
    if (current === null) {
      await dependencies.transactions.run(() => purgeWritten(dependencies, mediaId));
      return;
    }
    if (current.status !== 'processing') return;
    await fail(dependencies, current, 'processing_failed', true);
  };

/** Clears stored files once nothing points at them. Throws, so the queue retries, on any error. */
export const createPurgeStoredObjects =
  ({ files, storage }: MediaJobDependencies) =>
  async (objects: StoredObjects): Promise<void> => {
    for (const { key, uploadId } of objects.uploads) await storage.abort(key, uploadId);
    if (objects.privateKeys.length > 0) await files.removePrivate(objects.privateKeys);
    for (const prefix of objects.privatePrefixes) await files.removePrivatePrefix(prefix);
    for (const prefix of objects.publicPrefixes) await files.removePublicPrefix(prefix);
  };

const ABANDONED_BATCH = 50;

/**
 * Uploads left unfinished an hour after they began are removed, with their parts. Runs
 * every minute in the worker; answers how many it removed.
 */
export const createPruneAbandonedUploads =
  (dependencies: MediaJobDependencies) => async (): Promise<number> => {
    const { media, listings, jobs, audit, transactions, clock } = dependencies;
    const before = new Date(clock.now().getTime() - ABANDONED_AFTER_SECONDS * 1000);
    let removed = 0;
    for (const found of await media.findAbandoned(before, ABANDONED_BATCH)) {
      removed += await transactions.run(async () => {
        if ((await listings.lockForMedia(found.listingId, { deleted: true })) === null) return 0;
        const current = await media.findById(found.id);
        if (current?.status !== 'uploading') return 0;
        await media.remove(current.id);
        await purgeRemoved(jobs, current);
        await audit.recordSystemWrite({
          action: 'media.upload.abandon',
          entity: 'media',
          entityId: current.id,
          before: mediaSnapshot(current),
          after: null,
        });
        return 1;
      });
    }
    return removed;
  };
