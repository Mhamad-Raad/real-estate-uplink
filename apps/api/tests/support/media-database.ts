import { listings, type Database } from '@uplink/db';
import type { PgBoss } from 'pg-boss';
import { createAuditTrail } from '../../src/modules/audit/application/audit-trail.ts';
import { createDrizzleAuditLog } from '../../src/modules/audit/infrastructure/drizzle-audit-log.ts';
import { createDrizzleMediaListings } from '../../src/modules/media/infrastructure/drizzle-media-listings.ts';
import { createDrizzleMediaRepository } from '../../src/modules/media/infrastructure/drizzle-media-repository.ts';
import { createDrizzleTransactions } from '../../src/shared/infrastructure/drizzle-transactions.ts';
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
import { wireMediaDependencies } from '../../src/media-wiring.ts';
import { NEIGHBOURHOOD_ID } from './area-fixtures.ts';
import { InMemoryMediaStore } from './in-memory-media.ts';
import {
  inMemoryBackground,
  InMemoryMediaFiles,
  InMemoryUploadStorage,
} from './in-memory-media-storage.ts';
import { houseRow } from './listing-rows.ts';
import { memoryLogger } from './logger.ts';
import type { Minio } from './minio.ts';
import { OWNER, routeDatabase } from './route-database.ts';

/**
 * The media use cases on real rows with storage and jobs in memory, for tests that change the
 * photos of a house and send no file.
 */
export const mediaRowsOnly = (db: Database) => {
  const { transactions, executor } = createDrizzleTransactions(db);
  const store = new InMemoryMediaStore();
  return createMediaUseCases({
    media: createDrizzleMediaRepository(executor),
    listings: createDrizzleMediaListings(executor),
    audit: createAuditTrail(createDrizzleAuditLog(executor), systemClock),
    transactions,
    storage: new InMemoryUploadStorage(),
    files: new InMemoryMediaFiles(),
    jobs: store.jobs,
    clock: systemClock,
    background: inMemoryBackground().background,
  });
};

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

/**
 * The app on a database of the file's own, with the media module on real adapters: Postgres,
 * the job queue and MinIO. `worker` runs the worker's jobs on the same adapters.
 */
export const mediaDatabase = async (name: string, minio: Minio) => {
  let boss: PgBoss | undefined;
  let dependencies: MediaDependencies | undefined;
  let appUrl = '';
  const { background, settled } = inMemoryBackground();
  const mediaOf = async (db: Database, url: string) => {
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
    return createMediaUseCases(dependencies);
  };
  const route = await routeDatabase(name, { mediaOf, mediaOrigin: minio.publicOrigin });
  if (boss === undefined || dependencies === undefined) throw new Error('Media not wired');
  const queue = boss;
  const log = memoryLogger();
  const worker = createMediaWorkerJobs({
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
