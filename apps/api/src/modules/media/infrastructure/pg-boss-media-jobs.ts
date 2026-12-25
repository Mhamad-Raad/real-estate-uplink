import { JOB_QUEUE_SCHEMA } from '@uplink/db';
import { sql } from 'drizzle-orm';
import { fromDrizzle, PgBoss, type Job, type Queue } from 'pg-boss';
import { z } from 'zod';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { Logger } from '../../../shared/kernel/logger.ts';
import type { MediaJobs, StoredObjects } from '../application/ports.ts';
import type { MediaWorkerJobs } from '../application/media-use-cases.ts';

export const MEDIA_QUEUES = {
  process: 'media.process',
  processFailed: 'media.process.failed',
  purge: 'media.purge',
} as const;

const DAY = 24 * 60 * 60;

/**
 * A file is tried five times, the waits growing from 30 seconds to at most 10 minutes; then its
 * payload moves to the failed queue, whose worker marks it failed. A 16K room takes minutes to
 * tile, so a job may run for half an hour before it counts as stuck.
 */
const QUEUES: readonly (Queue & { readonly name: string })[] = [
  { name: MEDIA_QUEUES.processFailed, retryLimit: 10, retryDelay: 60, retryBackoff: true },
  {
    name: MEDIA_QUEUES.process,
    retryLimit: 4,
    retryDelay: 30,
    retryBackoff: true,
    retryDelayMax: 600,
    expireInSeconds: 30 * 60,
    deleteAfterSeconds: 7 * DAY,
    deadLetter: MEDIA_QUEUES.processFailed,
  },
  {
    name: MEDIA_QUEUES.purge,
    retryLimit: 10,
    retryDelay: 60,
    retryBackoff: true,
    retryDelayMax: 3600,
    deleteAfterSeconds: DAY,
  },
];

export type JobQueueOptions = {
  readonly url: string;
  readonly service: 'api' | 'worker';
  readonly logger: Logger;
};

/**
 * pg-boss on the app role: it never changes the queue schema (the migration installs it), and
 * only the worker runs maintenance. Errors pg-boss raises in the background are logged.
 */
export const createJobQueue = ({ url, service, logger }: JobQueueOptions) => {
  const boss = new PgBoss({
    connectionString: url,
    schema: JOB_QUEUE_SCHEMA,
    application_name: `uplink-${service}-queue`,
    max: service === 'worker' ? 4 : 2,
    migrate: false,
    schedule: false,
    supervise: service === 'worker',
    // REINDEX needs table ownership, which the app role does not have.
    reindex: false,
  });
  boss.on('error', (error) => {
    logger.error({ error: error.message, name: error.name }, 'job queue error');
  });
  return boss;
};

/** Creates the media queues if they are missing and brings their settings up to date. */
export const ensureMediaQueues = async (boss: PgBoss) => {
  for (const { name, ...options } of QUEUES) {
    await boss.createQueue(name, options);
    const { deadLetter, ...rest } = options;
    await boss.updateQueue(name, { ...rest, deadLetter: deadLetter ?? null });
  }
};

/** Sends media jobs inside the open transaction: undone with it, never sent for a lost write. */
export const createPgBossMediaJobs = (boss: PgBoss, executor: () => Executor): MediaJobs => {
  const inTransaction = () => ({ db: fromDrizzle(executor(), sql) });
  return {
    process: async (mediaId) => {
      await boss.send(MEDIA_QUEUES.process, { mediaId }, inTransaction());
    },
    purge: async (objects) => {
      await boss.send(MEDIA_QUEUES.purge, objects, inTransaction());
    },
  };
};

const processSchema = z.object({ mediaId: z.uuid() });
const purgeSchema = z.object({
  privateKeys: z.array(z.string().min(1)),
  privatePrefixes: z.array(z.string().regex(/^private\/media\/[0-9a-f-]{36}\/$/)),
  publicPrefixes: z.array(z.string().regex(/^public\/media\/[0-9a-f-]{36}\/$/)),
  uploads: z.array(z.object({ key: z.string().min(1), uploadId: z.string().min(1) })),
});

const each =
  <T>(schema: z.ZodType<T>, run: (data: T) => Promise<unknown>) =>
  async (jobs: Job<unknown>[]) => {
    for (const job of jobs) await run(schema.parse(job.data));
  };

/**
 * The worker's media handlers. One file at a time: a room can hold a gigabyte of pixels while it
 * is tiled. A thrown error fails the attempt, and pg-boss retries it with backoff.
 */
export const workMediaQueues = async (boss: PgBoss, jobs: MediaWorkerJobs) => {
  const one = { batchSize: 1, localConcurrency: 1 } as const;
  await boss.work(
    MEDIA_QUEUES.process,
    one,
    each(processSchema, ({ mediaId }) => jobs.processMedia(mediaId)),
  );
  await boss.work(
    MEDIA_QUEUES.processFailed,
    one,
    each(processSchema, ({ mediaId }) => jobs.failMedia(mediaId)),
  );
  await boss.work(
    MEDIA_QUEUES.purge,
    { batchSize: 1, localConcurrency: 2 },
    each(purgeSchema, (objects: StoredObjects) => jobs.purgeStoredObjects(objects)),
  );
};
