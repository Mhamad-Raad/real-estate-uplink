import { ROOM_PACK_CONTENT_TYPE } from '@uplink/contracts';
import { createDatabase } from '@uplink/db';
import { sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMediaUseCases } from '../../src/modules/media/application/media-use-cases.ts';
import type { StoredObjects } from '../../src/modules/media/application/ports.ts';
import {
  createReportDeadPurges,
  MEDIA_QUEUES,
  workMediaQueues,
} from '../../src/modules/media/infrastructure/pg-boss-media-jobs.ts';
import { wireMediaDependencies } from '../../src/media-wiring.ts';
import { memoryLogger } from '../support/logger.ts';
import { mediaCalls } from '../support/media-calls.ts';
import { addHouse, mediaDatabase } from '../support/media-database.ts';
import { mediaOf } from '../support/media-fixtures.ts';
import { startMinio, type Minio } from '../support/minio.ts';
import { OWNER } from '../support/route-database.ts';
import { cameraJpeg } from '../support/test-images.ts';

let minio: Minio;
let env: Awaited<ReturnType<typeof mediaDatabase>>;

beforeAll(async () => {
  minio = await startMinio();
  env = await mediaDatabase('media_queues', minio);
});

afterAll(async () => {
  await env.close();
  await minio.stop();
});

const { startUpload, sendParts, complete, nextJob } = mediaCalls(() => env);

describe('a clean-up that keeps failing', () => {
  it('is logged, and kept with its payload until someone sends it back', async () => {
    const lost: StoredObjects = {
      privateKeys: ['raw/house/lost-file'],
      privatePrefixes: [],
      publicPrefixes: [],
      uploads: [],
    };
    const { lines, logger } = memoryLogger();
    const broken = {
      ...env.worker,
      purgeStoredObjects: () => Promise.reject(new Error('storage is down')),
    };
    await env.boss.updateQueue(MEDIA_QUEUES.purge, { retryLimit: 0 });
    await workMediaQueues(env.boss, broken, logger);
    try {
      await env.dependencies.transactions.run(() => env.dependencies.jobs.purge(lost));
      const dead = () =>
        env.boss.findJobs<StoredObjects>(MEDIA_QUEUES.purgeFailed, { queued: true });
      await expect
        .poll(async () => (await dead()).map(({ data }) => data), { timeout: 20_000 })
        .toContainEqual(lost);
    } finally {
      for (const queue of [MEDIA_QUEUES.process, MEDIA_QUEUES.processFailed, MEDIA_QUEUES.purge]) {
        await env.boss.offWork(queue);
      }
      await env.boss.updateQueue(MEDIA_QUEUES.purge, { retryLimit: 10 });
    }
    expect(lines).toContainEqual({
      level: 'error',
      message: 'media job failed',
      fields: expect.objectContaining({ queue: MEDIA_QUEUES.purge }) as unknown,
    });
    const before = lines.length;
    const report = createReportDeadPurges(env.boss, logger);
    await report();
    const reported = lines.length - before;
    expect(reported).toBeGreaterThan(0);
    await report();
    expect(lines.length - before).toBe(reported);
    expect(JSON.stringify(lines)).not.toContain('lost-file');
    expect(await env.boss.redrive(MEDIA_QUEUES.purgeFailed)).toBe(reported);
    const back = await env.boss.fetch<StoredObjects>(MEDIA_QUEUES.purge, { batchSize: 100 });
    expect(back.map(({ data }) => data)).toContainEqual(lost);
    for (const { id } of back) await env.boss.complete(MEDIA_QUEUES.purge, id);
  });
});

describe('removing an unfinished upload', () => {
  it('queues its clean-up for ten minutes later', async () => {
    const body = await cameraJpeg(300, 200);
    const { media } = await startUpload(await addHouse(env.db), body);
    expect((await env.send('DELETE', `/v1/staff/media/${media.id}`, 'owner', {})).status).toBe(204);
    const queued = await env.boss.findJobs<StoredObjects>(MEDIA_QUEUES.purge, { queued: true });
    const job = queued.find(({ data }) => data.privateKeys.some((key) => key.includes(media.id)));
    if (job === undefined) throw new Error('No clean-up queued');
    const wait = (new Date(job.startAfter).getTime() - new Date(job.createdOn).getTime()) / 1000;
    expect(Math.round(wait)).toBe(600);
  });
});

describe('a job that comes again after its file was removed', () => {
  it('neither hurries nor delays the clean-ups already queued for the same folder', async () => {
    const id = randomUUID();
    const publicPrefixes = [`public/media/${id}/`];
    const removed = { privateKeys: [], privatePrefixes: [], publicPrefixes, uploads: [] };
    const { transactions, jobs } = env.dependencies;
    const waits = async () => {
      const queued = await env.boss.findJobs<StoredObjects>(MEDIA_QUEUES.purge, { queued: true });
      return queued
        .filter(({ data }) => data.publicPrefixes.includes(publicPrefixes[0] ?? ''))
        .map((job) => new Date(job.startAfter).getTime() - new Date(job.createdOn).getTime())
        .map((wait) => Math.round(wait / 1000))
        .sort((a, b) => a - b);
    };
    await transactions.run(() => jobs.purge(removed));
    await transactions.run(() => jobs.purge(removed, 600));
    expect(await waits()).toEqual([0, 600]);
    await env.worker.processMedia(id);
    expect(await waits()).toEqual([0, 600, 24 * 60 * 60]);
  });
});

describe('a storage slower than the database allows a waiting transaction', () => {
  it('neither loses the connection nor the upload', async () => {
    const errors: Error[] = [];
    const quick = createDatabase({
      url: env.appUrl,
      maxConnections: 2,
      applicationName: 'uplink-slow-storage-test',
      onConnectionError: (error) => errors.push(error),
      idleInTransactionMs: 300,
    });
    try {
      const wired = wireMediaDependencies({
        db: quick.db,
        env: minio.env,
        boss: env.boss,
        background: env.dependencies.background,
        clock: env.dependencies.clock,
      });
      const slowly =
        <A extends unknown[], R>(call: (...args: A) => Promise<R>) =>
        async (...args: A) => {
          await sleep(900);
          return call(...args);
        };
      const storage = {
        ...wired.storage,
        start: slowly(wired.storage.start),
        listParts: slowly(wired.storage.listParts),
        complete: slowly(wired.storage.complete),
      };
      const useCases = createMediaUseCases({ ...wired, storage });
      const context = { actor: OWNER, requestId: 'slow-storage', ip: null };
      const body = await cameraJpeg(300, 200);
      const upload = await useCases.startUpload(context, {
        listingId: await addHouse(env.db),
        kind: 'photo',
        contentType: 'image/jpeg',
        bytes: body.byteLength,
      });
      await sendParts({ partSize: upload.partSize, parts: [...upload.parts] }, body);
      expect((await useCases.completeUpload(context, upload.media.id)).status).toBe('processing');
      expect(errors).toEqual([]);
      await nextJob(MEDIA_QUEUES.process);
    } finally {
      await quick.close();
    }
  });
});

describe('a worker that is killed over a tour room', () => {
  /** Thirteen minutes pass without a word of the worker, and the queue is looked after. */
  const timePasses = async (id: string) => {
    await env.db.execute(
      sql`update pgboss.job set started_on = started_on - interval '13 minutes' where id = ${id}`,
    );
    await env.db.execute(sql`update pgboss.queue set monitor_claim_on = null, monitor_on = null`);
    await env.boss.supervise(MEDIA_QUEUES.process);
    // Its wait before the next try is over too.
    await env.db.execute(sql`update pgboss.job set start_after = now() where id = ${id}`);
  };

  it('gets it once more after 12 minutes, and then the room counts as failed', async () => {
    const mediaId = randomUUID();
    const { transactions, jobs } = env.dependencies;
    const room = mediaOf({ id: mediaId, contentType: ROOM_PACK_CONTENT_TYPE });
    await transactions.run(() => jobs.process(room));
    for (const attempt of [0, 1]) {
      const [job] = await env.boss.fetch<{ mediaId: string }>(MEDIA_QUEUES.process, {
        includeMetadata: true,
      });
      expect(job).toMatchObject({ data: { mediaId }, retryCount: attempt });
      await timePasses(job?.id ?? '');
    }
    expect(await env.boss.fetch(MEDIA_QUEUES.process)).toEqual([]);
    expect(await nextJob(MEDIA_QUEUES.processFailed)).toEqual({ mediaId });
  });
});

describe('the worker', () => {
  it('takes queued files off the queue and processes them', async () => {
    const house = await addHouse(env.db);
    const body = await cameraJpeg(500, 400);
    const upload = await startUpload(house, body);
    await sendParts(upload, body);
    await workMediaQueues(env.boss, env.worker, env.log.logger);
    try {
      await complete(upload.media.id);
      await expect
        .poll(async () => (await env.dependencies.media.findById(upload.media.id))?.status, {
          timeout: 20_000,
          interval: 250,
        })
        .toBe('ready');
    } finally {
      for (const queue of Object.values(MEDIA_QUEUES)) await env.boss.offWork(queue);
    }
  });
});
