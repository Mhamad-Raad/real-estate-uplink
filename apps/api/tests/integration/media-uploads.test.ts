import { mediaUploadSchema, staffMediaSchema, documentLinkSchema } from '@uplink/contracts';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { StoredObjects } from '../../src/modules/media/application/ports.ts';
import {
  MEDIA_QUEUES,
  workMediaQueues,
} from '../../src/modules/media/infrastructure/pg-boss-media-jobs.ts';
import { addHouse, mediaDatabase } from '../support/media-database.ts';
import { MINIO_IMAGE, startMinio, type Minio } from '../support/minio.ts';
import { errorOf } from '../support/route-database.ts';
import { cameraJpeg, carriesMetadata } from '../support/test-images.ts';

let minio: Minio;
let env: Awaited<ReturnType<typeof mediaDatabase>>;

beforeAll(async () => {
  minio = await startMinio();
  env = await mediaDatabase('media_uploads', minio);
});

afterAll(async () => {
  await env.close();
  await minio.stop();
});

type Kind = 'photo' | 'panorama';

const startUpload = async (listingId: string, body: Uint8Array, kind: Kind = 'photo') => {
  const res = await env.send('POST', `/v1/staff/listings/${listingId}/media/uploads`, 'owner', {
    kind,
    contentType: 'image/jpeg',
    bytes: body.byteLength,
  });
  expect(res.status).toBe(201);
  return mediaUploadSchema.parse(await res.json());
};

/** Sends the parts as the browser does: straight to storage, through the signed links. */
const sendParts = async (
  upload: { partSize: number; parts: { url: string }[] },
  body: Uint8Array,
) => {
  for (const [index, part] of upload.parts.entries()) {
    const chunk = body.subarray(index * upload.partSize, (index + 1) * upload.partSize);
    const res = await fetch(part.url, { method: 'PUT', body: Uint8Array.from(chunk) });
    expect(res.status, await res.text()).toBe(200);
  }
};

const complete = (id: string) => env.send('POST', `/v1/staff/media/${id}/complete`, 'owner', {});

/** Takes the next job of a queue, as the worker would, and settles it. */
const nextJob = async (queue: string) => {
  const [job] = await env.boss.fetch<{ mediaId: string }>(queue);
  if (job !== undefined) await env.boss.complete(queue, job.id);
  return job;
};

const publicGet = (key: string) => fetch(`${minio.publicOrigin}/${key}`);

describe('uploads to storage', () => {
  it('runs as the compose file does', () => {
    const compose = readFileSync(
      new URL('../../../../infra/docker/compose.local.yml', import.meta.url),
      'utf8',
    );
    expect(compose).toContain(MINIO_IMAGE);
  });

  it('take a photo through signed parts, queue it, and publish it with no metadata', async () => {
    const house = await addHouse(env.db);
    const body = await cameraJpeg(1200, 800);
    const upload = await startUpload(house, body);
    await sendParts(upload, body);
    const done = await complete(upload.media.id);
    expect(staffMediaSchema.parse(await done.json()).status).toBe('processing');

    const job = await nextJob(MEDIA_QUEUES.process);
    expect(job?.data).toEqual({ mediaId: upload.media.id });
    await env.worker.processMedia(upload.media.id);

    const listed = await env.send('GET', `/v1/staff/listings/${house}/media`, 'owner');
    const [photo] = staffMediaSchema.array().parse(await listed.json());
    expect(photo).toMatchObject({ status: 'ready', width: 1200, height: 800 });
    expect(photo?.variants.map(({ width }) => width)).toEqual([480, 960, 1200]);
    const largest = await fetch(photo?.variants.at(-1)?.url ?? '');
    expect(largest.status).toBe(200);
    const bytes = new Uint8Array(await largest.arrayBuffer());
    expect(await carriesMetadata(bytes)).toBe(false);
    expect(largest.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');

    // The raw upload, which held the GPS position, goes once the purge job runs.
    const purge = await env.boss.fetch<StoredObjects>(MEDIA_QUEUES.purge);
    const rawKey = `raw/${house}/${upload.media.id}`;
    expect(purge.flatMap((each) => each.data.privateKeys)).toContain(rawKey);
    for (const each of purge) {
      await env.worker.purgeStoredObjects(each.data);
      await env.boss.complete(MEDIA_QUEUES.purge, each.id);
    }
    await expect(env.dependencies.files.readRaw(rawKey, 1e9)).rejects.toThrow();
  });

  it('finishes when the parts were joined before but the write was lost', async () => {
    const house = await addHouse(env.db);
    const body = await cameraJpeg(300, 200);
    const upload = await startUpload(house, body);
    await sendParts(upload, body);
    const row = await env.dependencies.media.findById(upload.media.id);
    await env.dependencies.storage.complete(row?.storageKey ?? '', row?.uploadId ?? '');
    const done = await complete(upload.media.id);
    expect(done.status).toBe(200);
    expect((await nextJob(MEDIA_QUEUES.process))?.data).toEqual({ mediaId: upload.media.id });
  });

  it('refuses a part of another size than the one signed', async () => {
    const house = await addHouse(env.db);
    const body = await cameraJpeg(300, 200);
    const upload = await startUpload(house, body);
    const [part] = upload.parts;
    const res = await fetch(part?.url ?? '', {
      method: 'PUT',
      body: Uint8Array.from(body.subarray(1)),
    });
    expect(res.status).toBe(403);
    const early = await complete(upload.media.id);
    expect(early.status).toBe(422);
    expect((await errorOf(early)).details).toEqual({ rule: 'upload_incomplete' });
    expect(await nextJob(MEDIA_QUEUES.process)).toBeUndefined();
  });

  it('refuses for good a file whose bytes are not the declared type', async () => {
    const house = await addHouse(env.db);
    const png = await sharp({
      create: { width: 64, height: 64, channels: 3, background: '#808080' },
    })
      .png()
      .toBuffer();
    const upload = await startUpload(house, png);
    await sendParts(upload, png);
    await complete(upload.media.id);
    await nextJob(MEDIA_QUEUES.process);
    await env.worker.processMedia(upload.media.id);
    const listed = await env.send('GET', `/v1/staff/listings/${house}/media`, 'owner');
    const [file] = staffMediaSchema.array().parse(await listed.json());
    expect(file).toMatchObject({ status: 'failed', failure: 'type_not_allowed' });
    const retry = await env.send('POST', `/v1/staff/media/${upload.media.id}/retry`, 'owner', {});
    expect((await errorOf(retry)).details).toEqual({ rule: 'not_retryable' });
  });

  it('moves a file the queue gave up on to the failed queue, which marks it', async () => {
    const house = await addHouse(env.db);
    const body = await cameraJpeg(300, 200);
    const upload = await startUpload(house, body);
    await sendParts(upload, body);
    await env.boss.updateQueue(MEDIA_QUEUES.process, { retryLimit: 0 });
    try {
      await complete(upload.media.id);
      const [job] = await env.boss.fetch(MEDIA_QUEUES.process);
      if (job === undefined) throw new Error('No job queued');
      await env.boss.fail(MEDIA_QUEUES.process, job.id, { message: 'storage is down' });
    } finally {
      await env.boss.updateQueue(MEDIA_QUEUES.process, { retryLimit: 4 });
    }
    const dead = await nextJob(MEDIA_QUEUES.processFailed);
    expect(dead?.data).toEqual({ mediaId: upload.media.id });
    await env.worker.failMedia(upload.media.id);
    const listed = await env.send('GET', `/v1/staff/listings/${house}/media`, 'owner');
    const [file] = staffMediaSchema.array().parse(await listed.json());
    expect(file).toMatchObject({ status: 'failed', failure: 'processing_failed' });

    const retried = await env.send('POST', `/v1/staff/media/${upload.media.id}/retry`, 'owner', {});
    expect(staffMediaSchema.parse(await retried.json()).status).toBe('processing');
    await nextJob(MEDIA_QUEUES.process);
    await env.worker.processMedia(upload.media.id);
    const again = await env.send('GET', `/v1/staff/listings/${house}/media`, 'owner');
    expect(staffMediaSchema.array().parse(await again.json())[0]?.status).toBe('ready');
  });

  it('sends no job for a write that was undone', async () => {
    const { transactions, jobs } = env.dependencies;
    const undone = transactions.run(async () => {
      await jobs.process('00000000-0000-7000-8000-00000000dead');
      throw new Error('undo');
    });
    await expect(undone).rejects.toThrow('undo');
    expect(await nextJob(MEDIA_QUEUES.process)).toBeUndefined();
  });

  it('cuts a room into tiles the tour viewer reads', async () => {
    const house = await addHouse(env.db);
    const body = await cameraJpeg(4096, 2048);
    const upload = await startUpload(house, body, 'panorama');
    await sendParts(upload, body);
    await complete(upload.media.id);
    await nextJob(MEDIA_QUEUES.process);
    await env.worker.processMedia(upload.media.id);
    const room = await env.dependencies.media.findById(upload.media.id);
    expect(room?.tiles?.levels).toEqual([{ width: 4096, cols: 8, rows: 4 }]);
    const tile = await publicGet(`${room?.tiles?.folderKey ?? ''}/0/7_3.jpg`);
    expect(tile.status).toBe(200);
    expect((await sharp(new Uint8Array(await tile.arrayBuffer())).metadata()).width).toBe(512);
  });
});

describe('clearing stored files', () => {
  it('removes a document folder from the private bucket, and only that one', async () => {
    const { files } = env.dependencies;
    const pdf = new TextEncoder().encode('%PDF-1.7');
    await files.writePrivate('private/media/one/a/document.pdf', pdf, 'application/pdf');
    await files.writePrivate('private/media/two/a/document.pdf', pdf, 'application/pdf');
    await env.worker.purgeStoredObjects({
      privateKeys: [],
      privatePrefixes: ['private/media/one/'],
      publicPrefixes: [],
      uploads: [],
    });
    await expect(files.readRaw('private/media/one/a/document.pdf', 1e9)).rejects.toThrow();
    expect((await files.readRaw('private/media/two/a/document.pdf', 1e9)).bytes).toHaveLength(8);
  });
});

describe('the worker', () => {
  it('takes queued files off the queue and processes them', async () => {
    const house = await addHouse(env.db);
    const body = await cameraJpeg(500, 400);
    const upload = await startUpload(house, body);
    await sendParts(upload, body);
    await workMediaQueues(env.boss, env.worker);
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

describe('the owner agreement', () => {
  it('stays private, opens through a short signed link, and becomes the current one', async () => {
    const house = await addHouse(env.db);
    const pdf = new TextEncoder().encode('%PDF-1.7\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n');
    const res = await env.send('POST', `/v1/staff/listings/${house}/agreement/uploads`, 'owner', {
      contentType: 'application/pdf',
      bytes: pdf.byteLength,
    });
    const upload = mediaUploadSchema.parse(await res.json());
    await sendParts(upload, pdf);
    await complete(upload.media.id);
    await nextJob(MEDIA_QUEUES.process);
    await env.worker.processMedia(upload.media.id);

    const stored = await env.dependencies.media.findById(upload.media.id);
    const documentKey = stored?.documentKey ?? '';
    expect(documentKey).toMatch(/^private\/media\//);
    const anonymous = await fetch(
      `${minio.settings.endpoint}/${minio.settings.privateBucket}/${documentKey}`,
    );
    expect(anonymous.status).toBe(403);
    const listing = await env.dependencies.listings.find(house);
    expect(listing?.ownerAgreementMediaId).toBe(upload.media.id);

    const viewer = await env.send('GET', `/v1/staff/media/${upload.media.id}/document`, 'viewer');
    expect(viewer.status).toBe(403);
    const opened = await env.send('GET', `/v1/staff/media/${upload.media.id}/document`, 'owner');
    const link = documentLinkSchema.parse(await opened.json());
    const download = await fetch(link.url);
    expect(download.status).toBe(200);
    expect(download.headers.get('Content-Disposition')).toBe(
      'attachment; filename="agreement.pdf"',
    );
    expect(new Uint8Array(await download.arrayBuffer())).toEqual(pdf);

    const listedByViewer = await env.send('GET', `/v1/staff/listings/${house}/media`, 'viewer');
    expect(staffMediaSchema.array().parse(await listedByViewer.json())).toEqual([]);
    const removal = await env.send('DELETE', `/v1/staff/media/${upload.media.id}`, 'owner');
    expect((await errorOf(removal)).details).toEqual({ rule: 'agreement_in_use' });
  });
});
