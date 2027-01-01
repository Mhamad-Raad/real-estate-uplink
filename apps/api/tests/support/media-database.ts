import { listings, media, type Database } from '@uplink/db';
import type { PgBoss } from 'pg-boss';
import {
  createJobQueue,
  ensureMediaQueues,
} from '../../src/modules/media/infrastructure/pg-boss-media-jobs.ts';
import { createSharpImageProcessor } from '../../src/modules/media/infrastructure/sharp-image-processor.ts';
import { systemClock } from '../../src/shared/kernel/clock.ts';
import {
  createFileUseCases,
  createFileWorkerJobs,
  type FileDependencies,
  wireMediaDependencies,
} from '../../src/media-wiring.ts';
import { NEIGHBOURHOOD_ID } from './area-fixtures.ts';
import { inMemoryBackground } from './in-memory-media-storage.ts';
import { houseRow } from './listing-rows.ts';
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
    .values(
      houseRow({
        code: `UPL-${String(8000 + houses)}`,
        areaId: NEIGHBOURHOOD_ID,
        createdBy: OWNER.id,
        ...changes,
      }),
    )
    .returning({ id: listings.id });
  if (row === undefined) throw new Error('No house written');
  return row.id;
};

/** A house customers see, as it takes: published, with its facts and a photo. */
export const addPublicHouse = async (db: Database) => {
  const id = await addHouse(db, {
    status: 'published',
    publishedAt: new Date('2026-01-01T00:00:00Z'),
    bedrooms: 3,
    bathrooms: 2,
    floors: 2,
  });
  await db.insert(media).values({
    listingId: id,
    kind: 'photo',
    storageKey: `samples/photos/${id}`,
    status: 'ready',
    width: 1200,
    height: 900,
    variants: [{ width: 600, key: `samples/photos/${id}.jpg` }],
    isPrivate: false,
  });
  return id;
};

/**
 * The app on a database of the file's own, with the media and tours modules on real adapters: Postgres,
 * the job queue and MinIO. `worker` runs the worker's jobs on the same adapters.
 */
export const mediaDatabase = async (name: string, minio: Minio) => {
  let boss: PgBoss | undefined;
  let dependencies: FileDependencies | undefined;
  let appUrl = '';
  const { background, settled } = inMemoryBackground();
  const filesOf = async (db: Database, url: string) => {
    appUrl = url;
    boss = createJobQueue({ url, service: 'api', logger: memoryLogger().logger });
    await boss.start();
    await ensureMediaQueues(boss);
    dependencies = wireMediaDependencies({
      db,
      env: minio.env,
      boss,
      background,
      clock: systemClock,
    });
    return createFileUseCases(dependencies);
  };
  const route = await routeDatabase(name, { filesOf, mediaOrigin: minio.publicOrigin });
  if (boss === undefined || dependencies === undefined) throw new Error('Media not wired');
  const queue = boss;
  const log = memoryLogger();
  const worker = createFileWorkerJobs({
    ...dependencies,
    images: createSharpImageProcessor(),
    logger: log.logger,
  });
  return {
    ...route,
    boss: queue,
    dependencies,
    appUrl,
    worker,
    log,
    settled,
    close: async () => {
      await queue.stop({ graceful: false });
      await route.close();
    },
  };
};
