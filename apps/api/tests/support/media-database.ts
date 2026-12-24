import { listings, type Database } from '@uplink/db';
import type { PgBoss } from 'pg-boss';
import {
  createMediaUseCases,
  createMediaWorkerJobs,
  type MediaDependencies,
} from '../../src/modules/media/application/media-use-cases.ts';
import {
  createJobQueue,
  ensureMediaQueues,
} from '../../src/modules/media/infrastructure/pg-boss-media-jobs.ts';
import { createSharpImageProcessor } from '../../src/modules/media/infrastructure/sharp-image-processor.ts';
import { systemClock } from '../../src/shared/kernel/clock.ts';
import { wireMediaDependencies } from '../../src/wiring.ts';
import { inMemoryBackground } from './in-memory-media-storage.ts';
import { memoryLogger } from './logger.ts';
import type { Minio } from './minio.ts';
import { OWNER, routeDatabase } from './route-database.ts';

let houses = 0;

/** A draft house of the file's own; the code is unique per call. */
export const addHouse = async (
  db: Database,
  changes: Partial<typeof listings.$inferInsert> = {},
) => {
  houses += 1;
  const [row] = await db
    .insert(listings)
    .values({
      code: `UPL-${String(8000 + houses)}`,
      propertyType: 'house',
      deal: 'sale',
      currency: 'USD',
      titleI18n: { ckb: 'خانووی نموونە' },
      createdBy: OWNER.id,
      isSample: true,
      ...changes,
    })
    .returning({ id: listings.id });
  if (row === undefined) throw new Error('No house written');
  return row.id;
};

/**
 * The app on a database of the file's own, with the media module on real adapters: Postgres,
 * the job queue and MinIO. `worker` runs the worker's jobs on the same adapters.
 */
export const mediaDatabase = async (name: string, minio: Minio) => {
  let boss: PgBoss | undefined;
  let dependencies: MediaDependencies | undefined;
  const { background, settled } = inMemoryBackground();
  const mediaOf = async (db: Database, appUrl: string) => {
    boss = createJobQueue({ url: appUrl, service: 'api', logger: memoryLogger().logger });
    await boss.start();
    await ensureMediaQueues(boss);
    dependencies = wireMediaDependencies({
      db,
      env: {
        S3_ENDPOINT: minio.settings.endpoint,
        S3_REGION: minio.settings.region,
        S3_ACCESS_KEY_ID: minio.settings.accessKeyId,
        S3_SECRET_ACCESS_KEY: minio.settings.secretAccessKey,
        MEDIA_PUBLIC_BUCKET: minio.settings.publicBucket,
        MEDIA_PRIVATE_BUCKET: minio.settings.privateBucket,
      },
      boss,
      background,
      clock: systemClock,
    });
    return createMediaUseCases(dependencies);
  };
  const route = await routeDatabase(name, { mediaOf, mediaOrigin: minio.publicOrigin });
  if (boss === undefined || dependencies === undefined) throw new Error('Media not wired');
  const queue = boss;
  const worker = createMediaWorkerJobs({ ...dependencies, images: createSharpImageProcessor() });
  return {
    ...route,
    boss: queue,
    dependencies,
    worker,
    settled,
    close: async () => {
      await queue.stop({ graceful: false });
      await route.close();
    },
  };
};
