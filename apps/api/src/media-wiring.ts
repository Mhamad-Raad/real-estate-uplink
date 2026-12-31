import type { Database } from '@uplink/db';
import type { PgBoss } from 'pg-boss';
import type { Env } from './config/env.ts';
import { createAuditTrail } from './modules/audit/application/audit-trail.ts';
import { createDrizzleAuditLog } from './modules/audit/infrastructure/drizzle-audit-log.ts';
import {
  type MediaDependencies,
  createMediaUseCases,
  createMediaWorkerJobs,
} from './modules/media/application/media-use-cases.ts';
import type { ImageProcessor } from './modules/media/application/ports.ts';
import { createDrizzleMediaListings } from './modules/media/infrastructure/drizzle-media-listings.ts';
import { createDrizzleMediaRepository } from './modules/media/infrastructure/drizzle-media-repository.ts';
import { createPgBossMediaJobs } from './modules/media/infrastructure/pg-boss-media-jobs.ts';
import { createSharpImageProcessor } from './modules/media/infrastructure/sharp-image-processor.ts';
import {
  createS3Client,
  createS3MediaFiles,
  createS3UploadStorage,
  type S3Settings,
} from './modules/media/infrastructure/s3-media-storage.ts';
import type { HashText } from './modules/tours/application/read-folder.ts';
import type { TourDependencies } from './modules/tours/application/tour-access.ts';
import { createExpireTourImports, createRoomPacks } from './modules/tours/application/tour-jobs.ts';
import { createTourUseCases } from './modules/tours/application/tour-use-cases.ts';
import { createDrizzleTourImportRepository } from './modules/tours/infrastructure/drizzle-tour-import-repository.ts';
import { createDrizzleTourRepository } from './modules/tours/infrastructure/drizzle-tour-repository.ts';
import { sha256Text } from './modules/tours/infrastructure/hash-text.ts';
import { createDrizzleTransactions } from './shared/infrastructure/drizzle-transactions.ts';
import type { Background } from './shared/kernel/background.ts';
import type { Clock } from './shared/kernel/clock.ts';
import type { Logger } from './shared/kernel/logger.ts';

export type MediaStorageEnv = Pick<
  Env,
  | 'S3_ENDPOINT'
  | 'S3_REGION'
  | 'S3_ACCESS_KEY_ID'
  | 'S3_SECRET_ACCESS_KEY'
  | 'MEDIA_PUBLIC_BUCKET'
  | 'MEDIA_PRIVATE_BUCKET'
>;

export const s3SettingsOf = (env: MediaStorageEnv): S3Settings => ({
  endpoint: env.S3_ENDPOINT,
  region: env.S3_REGION,
  accessKeyId: env.S3_ACCESS_KEY_ID,
  secretAccessKey: env.S3_SECRET_ACCESS_KEY,
  publicBucket: env.MEDIA_PUBLIC_BUCKET,
  privateBucket: env.MEDIA_PRIVATE_BUCKET,
});

export type MediaWiringOptions = {
  readonly db: Database;
  readonly env: MediaStorageEnv;
  readonly boss: PgBoss;
  readonly background: Background;
  readonly clock: Clock;
};

/** What the media and tours modules work with. A tour's rooms are files, so both share it. */
export type FileDependencies = MediaDependencies &
  Pick<TourDependencies, 'tours' | 'imports'> & { readonly hashText: HashText };

/**
 * The adapters of both modules on one database: rows, audit entries and queued jobs share the
 * open transaction, so a job is sent only when its write commits.
 */
export const wireMediaDependencies = (options: MediaWiringOptions): FileDependencies => {
  const { db, env, boss, background, clock } = options;
  const { transactions, executor, snapshot } = createDrizzleTransactions(db);
  const settings = s3SettingsOf(env);
  const client = createS3Client(settings);
  return {
    media: createDrizzleMediaRepository(executor),
    listings: createDrizzleMediaListings(executor),
    storage: createS3UploadStorage(client, settings),
    files: createS3MediaFiles(client, settings),
    jobs: createPgBossMediaJobs(boss, executor),
    audit: createAuditTrail(createDrizzleAuditLog(executor), clock),
    transactions,
    clock,
    background,
    tours: createDrizzleTourRepository(executor, snapshot),
    imports: createDrizzleTourImportRepository(executor, snapshot),
    hashText: sha256Text,
  };
};

/** What staff do with a house's files and its tour. */
export const createFileUseCases = (dependencies: FileDependencies) => ({
  media: createMediaUseCases(dependencies),
  tours: createTourUseCases(dependencies),
});

export type FileUseCases = ReturnType<typeof createFileUseCases>;

export const wireFiles = (options: MediaWiringOptions) =>
  createFileUseCases(wireMediaDependencies(options));

/** The worker's jobs for both: the media jobs build a tour when its last room is ready. */
export const createFileWorkerJobs = (
  dependencies: FileDependencies & { readonly images: ImageProcessor; readonly logger: Logger },
) => ({
  ...createMediaWorkerJobs({ ...dependencies, roomPacks: createRoomPacks(dependencies) }),
  expireTourImports: createExpireTourImports(dependencies),
});

/** The worker's jobs on the same adapters, and sharp for the images. */
export const wireFileWorker = (options: MediaWiringOptions & { readonly logger: Logger }) =>
  createFileWorkerJobs({
    ...wireMediaDependencies(options),
    images: createSharpImageProcessor(),
    logger: options.logger,
  });
