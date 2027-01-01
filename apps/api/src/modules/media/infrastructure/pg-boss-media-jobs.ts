import { JOB_QUEUE_SCHEMA } from '@uplink/db';
import { sql } from 'drizzle-orm';
import { fromDrizzle, PgBoss, type Job, type Queue } from 'pg-boss';
import { z } from 'zod';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import { describeError } from '../../../shared/kernel/describe-error.ts';
import type { Logger } from '../../../shared/kernel/logger.ts';
import type { MediaJobs, StoredObjects } from '../application/ports.ts';
import { ROOM_PACK_TYPE } from '../domain/media.ts';
import type { MediaWorkerJobs } from '../application/media-use-cases.ts';

export const MEDIA_QUEUES = {
  process: 'media.process',
  processFailed: 'media.process.failed',
  purge: 'media.purge',
  purgeFailed: 'media.purge.failed',
} as const;

const DAY = 24 * 60 * 60;

/**
 * A file is tried five times, the waits growing from 30 seconds to at most 10 minutes; then its
 * payload moves to the failed queue, whose worker marks it failed. A 16K room takes minutes to
 * tile, so a job may run for half an hour before it counts as stuck.
 */
const QUEUES: readonly (Queue & { readonly name: string })[] = [
  // Clean-ups that kept failing wait here, with their payload, for a person: nothing works this
  // queue. `boss.redrive('media.purge.failed')` sends them back once storage is well.
  { name: MEDIA_QUEUES.purgeFailed, retentionSeconds: 365 * DAY },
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
    deadLetter: MEDIA_QUEUES.purgeFailed,
  },
];

/**
 * A room pack takes seconds, and its thread is stopped after 10 minutes. So a worker that was killed
 * over one is noticed soon, and the room is tried once more; then it counts as failed, and staff
 * can try it again or send it anew, instead of watching it "processing" for hours.
 */
const ROOM_PACK_JOB = { expireInSeconds: 12 * 60, retryLimit: 1 } as const;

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
    logger.error({ error: describeError(error) }, 'job queue error');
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
    process: async ({ id, contentType }) => {
      const options = contentType === ROOM_PACK_TYPE ? ROOM_PACK_JOB : {};
      await boss.send(MEDIA_QUEUES.process, { mediaId: id }, { ...inTransaction(), ...options });
    },
    purge: async (objects, afterSeconds = 0) => {
      const options = { ...inTransaction(), startAfter: afterSeconds };
      await boss.send(MEDIA_QUEUES.purge, objects, options);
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

/** Runs each job; a failed attempt is logged by its queue and job id only, then thrown on. */
const handler =
  (logger: Logger) =>
  <T>(schema: z.ZodType<T>, run: (data: T) => Promise<unknown>) =>
  async (jobs: Job<unknown>[]) => {
    for (const { id, name, data } of jobs) {
      try {
        await run(schema.parse(data));
      } catch (error) {
        logger.error({ queue: name, jobId: id, error: describeError(error) }, 'media job failed');
        throw error;
      }
    }
  };

/**
 * Logs, once per worker run, each clean-up that ran out of retries, so files that should be gone
 * are never kept in silence.
 */
export const createReportDeadPurges = (boss: PgBoss, logger: Logger) => {
  const reported = new Set<string>();
  return async () => {
    for (const job of await boss.findJobs(MEDIA_QUEUES.purgeFailed, { queued: true })) {
      if (reported.has(job.id)) continue;
      reported.add(job.id);
      const fields = { queue: MEDIA_QUEUES.purgeFailed, jobId: job.id, sourceId: job.sourceId };
      logger.error(fields, 'stored files were not cleared; the job waits in the failed queue');
    }
  };
};

/**
 * The worker's media handlers. One file at a time: a room can hold a gigabyte of pixels while it
 * is tiled. A thrown error fails the attempt, and pg-boss retries it with backoff.
 */
export const workMediaQueues = async (boss: PgBoss, jobs: MediaWorkerJobs, logger: Logger) => {
  const each = handler(logger);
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
