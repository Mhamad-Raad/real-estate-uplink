import { createDatabase, media, type Database } from '@uplink/db';
import { createScratchDatabase } from '@uplink/db/testing';
import type { PgBoss } from 'pg-boss';
import { inject } from 'vitest';
import {
  createJobQueue,
  ensureMediaQueues,
} from '../../src/modules/media/infrastructure/pg-boss-media-jobs.ts';
import { systemClock } from '../../src/shared/kernel/clock.ts';
import {
  createFileUseCases,
  createFileWorkerJobs,
  wireMediaDependencies,
} from '../../src/media-wiring.ts';
import {
  inMemoryBackground,
  InMemoryMediaFiles,
  InMemoryUploadStorage,
} from './in-memory-media-storage.ts';
import { memoryLogger } from './logger.ts';
import { addHouse } from './media-database.ts';
import { bodyOf, FakeImageProcessor, JPEG_HEAD, PDF_HEAD } from './media-use-cases.ts';
import { addFixtures, OWNER } from './route-database.ts';

const NO_STORAGE = {
  S3_ENDPOINT: 'http://storage.invalid',
  S3_REGION: 'auto',
  S3_ACCESS_KEY_ID: 'unused',
  S3_SECRET_ACCESS_KEY: 'unused',
  MEDIA_PUBLIC_BUCKET: 'public',
  MEDIA_PRIVATE_BUCKET: 'private',
};

/** Every media write there is, on real rows and jobs; only the stored files are in memory. */
const mediaWriters = (db: Database, boss: PgBoss) => {
  const storage = new InMemoryUploadStorage();
  const files = new InMemoryMediaFiles();
  const { background } = inMemoryBackground();
  const wired = wireMediaDependencies({
    db,
    env: NO_STORAGE,
    boss,
    background,
    clock: systemClock,
  });
  const dependencies = { ...wired, storage, files };
  const fileUseCases = createFileUseCases(dependencies);
  const useCases = fileUseCases.media;
  const { logger } = memoryLogger();
  const worker = createFileWorkerJobs({
    ...dependencies,
    images: new FakeImageProcessor(),
    logger,
  });
  const context = { actor: OWNER, requestId: 'media-writers', ip: null };

  const addFile = async (listingId: string, changes: Partial<typeof media.$inferInsert>) => {
    const id = changes.id ?? (await wired.media.newId());
    const storageKey = changes.storageKey ?? `raw/${listingId}/${id}`;
    await db.insert(media).values({
      kind: 'photo',
      contentType: 'image/jpeg',
      bytes: 100,
      isPrivate: false,
      ...changes,
      id,
      listingId,
      storageKey,
    });
    return { id, storageKey };
  };

  const addQueued = async (listingId: string, kind: 'photo' | 'document') => {
    const document = kind === 'document';
    const contentType = document ? 'application/pdf' : 'image/jpeg';
    const changes = { kind, contentType, isPrivate: document, status: 'processing' } as const;
    const file = await addFile(listingId, changes);
    const body = bodyOf(document ? PDF_HEAD : JPEG_HEAD);
    files.privateObjects.set(file.storageKey, { body, contentType });
    return file.id;
  };

  const addSent = async (listingId: string) => {
    const id = await wired.media.newId();
    const storageKey = `raw/${listingId}/${id}`;
    const uploadId = await storage.start(storageKey, 'image/jpeg');
    storage.sendParts(uploadId, [{ number: 1, size: 100 }]);
    await addFile(listingId, { id, storageKey, uploadId, status: 'uploading' });
    return id;
  };

  /** A new house with files in every state, and each write that can touch them, not started. */
  const houseWithWrites = async () => {
    const listingId = await addHouse(db);
    const photos: string[] = [];
    for (const sortOrder of [0, 1, 2, 3]) {
      photos.push((await addFile(listingId, { status: 'ready', sortOrder })).id);
    }
    const [removed = ''] = photos;
    const failure = { status: 'failed', failure: 'processing_failed' } as const;
    const failed = (await addFile(listingId, failure)).id;
    const sent = await addSent(listingId);
    const queued = await addQueued(listingId, 'photo');
    const agreement = await addQueued(listingId, 'document');
    const givenUp = await addQueued(listingId, 'photo');
    const createdAt = new Date('2020-01-01T00:00:00Z');
    await addFile(listingId, { status: 'uploading', uploadId: 'left', createdAt });
    const order = { listingId, version: await wired.listings.versionOf(listingId) };
    const upload = { listingId, kind: 'photo', contentType: 'image/jpeg', bytes: 100 } as const;
    const writes: readonly (() => Promise<unknown>)[] = [
      () => useCases.reorderPhotos(context, { ...order, photoIds: [...photos].reverse() }),
      () => useCases.startUpload(context, upload),
      () => useCases.completeUpload(context, sent),
      () => useCases.retryMedia(context, failed),
      () => useCases.removeMedia(context, removed),
      () => worker.processMedia(queued),
      () => worker.processMedia(agreement),
      () => worker.failMedia(givenUp),
      () => worker.pruneAbandonedUploads(),
    ];
    return { listingId, writes };
  };
  return { houseWithWrites, addFile, fileUseCases, useCases, context, worker, storage, files };
};

/** `mediaWriters` on a database of the file's own, and a second connection to watch it from. */
export const mediaWriterDatabase = async (name: string) => {
  const { appUrl: url } = await createScratchDatabase(inject('ownerUrl'), name);
  const connect = (applicationName: string, maxConnections: number) =>
    createDatabase({
      url,
      maxConnections,
      applicationName,
      onConnectionError: (error) => {
        throw error;
      },
    });
  const application = `${name}-writers`;
  const writers = connect(application, 12);
  const observer = connect(`${name}-observer`, 2);
  await addFixtures(observer.db);
  const boss = createJobQueue({ url, service: 'api', logger: memoryLogger().logger });
  await boss.start();
  await ensureMediaQueues(boss);
  return {
    ...mediaWriters(writers.db, boss),
    db: observer.db,
    application,
    close: async () => {
      await boss.stop({ graceful: false });
      await writers.close();
      await observer.close();
    },
  };
};
