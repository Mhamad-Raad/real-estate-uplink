import type { Background } from '../../../shared/kernel/background.ts';
import type { Clock } from '../../../shared/kernel/clock.ts';
import type { Logger } from '../../../shared/kernel/logger.ts';
import type { Transactions } from '../../../shared/kernel/transactions.ts';
import type { AuditTrail } from '../../audit/application/audit-trail.ts';
import {
  createFailMedia,
  createProcessMedia,
  createPruneAbandonedUploads,
  createPurgeStoredObjects,
} from './media-jobs.ts';
import { createReorderPhotos } from './photo-order.ts';
import type {
  ImageProcessor,
  MediaFiles,
  MediaJobs,
  MediaListings,
  MediaRepository,
  RoomPacks,
  UploadStorage,
} from './ports.ts';
import { createRenewUpload } from './renew-upload.ts';
import { createListMedia, createOpenDocument } from './staff-media-reads.ts';
import { createCompleteUpload, createRemoveMedia, createRetryMedia } from './staff-media-writes.ts';
import { createStartUpload } from './start-upload.ts';

export type MediaDependencies = {
  readonly media: MediaRepository;
  readonly listings: MediaListings;
  readonly storage: UploadStorage;
  readonly files: MediaFiles;
  readonly jobs: MediaJobs;
  readonly audit: AuditTrail;
  readonly transactions: Transactions;
  readonly clock: Clock;
  readonly background: Background;
};

/** What staff do with the files of a house. */
export const createMediaUseCases = (dependencies: MediaDependencies) => ({
  listMedia: createListMedia(dependencies),
  startUpload: createStartUpload(dependencies),
  renewUpload: createRenewUpload(dependencies),
  completeUpload: createCompleteUpload(dependencies),
  retryMedia: createRetryMedia(dependencies),
  removeMedia: createRemoveMedia(dependencies),
  reorderPhotos: createReorderPhotos(dependencies),
  openDocument: createOpenDocument(dependencies),
});

export type MediaUseCases = ReturnType<typeof createMediaUseCases>;

/** What the worker does with them. */
export const createMediaWorkerJobs = (
  dependencies: MediaDependencies & {
    readonly images: ImageProcessor;
    readonly logger: Logger;
    readonly roomPacks: RoomPacks;
  },
) => ({
  processMedia: createProcessMedia(dependencies),
  failMedia: createFailMedia(dependencies),
  purgeStoredObjects: createPurgeStoredObjects(dependencies),
  pruneAbandonedUploads: createPruneAbandonedUploads(dependencies),
});

export type MediaWorkerJobs = ReturnType<typeof createMediaWorkerJobs>;
