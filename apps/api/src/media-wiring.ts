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

/**
 * The media module's adapters on one database: rows, audit entries and queued jobs share the
 * open transaction, so a job is sent only when its write commits.
 */
export const wireMediaDependencies = (options: MediaWiringOptions): MediaDependencies => {
  const { db, env, boss, background, clock } = options;
  const { transactions, executor } = createDrizzleTransactions(db);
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
  };
};

export const wireMedia = (options: MediaWiringOptions) =>
  createMediaUseCases(wireMediaDependencies(options));

/** The worker's media jobs: the same adapters, and sharp for the images. */
export const wireMediaWorker = (options: MediaWiringOptions & { readonly logger: Logger }) =>
  createMediaWorkerJobs({
    ...wireMediaDependencies(options),
    images: createSharpImageProcessor(),
    logger: options.logger,
  });
