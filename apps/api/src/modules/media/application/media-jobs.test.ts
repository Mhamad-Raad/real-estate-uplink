import { describe, expect, it } from 'vitest';
import { LISTING_ID, MEDIA_AT, mediaOf } from '../../../../tests/support/media-fixtures.ts';
import { inMemoryMedia } from '../../../../tests/support/media-use-cases.ts';
import type { Media } from '../domain/media.ts';
import { staffAs } from '../../../../tests/support/area-fixtures.ts';

const JPEG_HEAD = [0xff, 0xd8, 0xff, 0xe0];
const PDF_HEAD = [...new TextEncoder().encode('%PDF-1.7')];
const bodyOf = (head: readonly number[], rest = 'image data') =>
  Uint8Array.from([...head, ...new TextEncoder().encode(rest)]);

const queued = (
  env: ReturnType<typeof inMemoryMedia>,
  changes: Partial<Media>,
  body: Uint8Array,
) => {
  const media = mediaOf({ status: 'processing', width: null, height: null, ...changes });
  env.store.addMedia(media);
  env.files.privateObjects.set(media.storageKey, { body, contentType: 'application/octet-stream' });
  return media;
};

const writtenBy = (mediaId: string) => ({
  privateKeys: [],
  privatePrefixes: [`private/media/${mediaId}/`],
  publicPrefixes: [`public/media/${mediaId}/`],
  uploads: [],
});

describe('processing a photo', () => {
  it('writes every format at each width up to the source, and marks it ready', async () => {
    const env = inMemoryMedia();
    env.images.size = { width: 1800, height: 1200 };
    const photo = queued(env, {}, bodyOf(JPEG_HEAD));
    await env.worker.processMedia(photo.id);
    const ready = env.store.file(photo.id);
    expect(ready).toMatchObject({
      status: 'ready',
      width: 1800,
      height: 1200,
      placeholder: 'AAAA',
    });
    expect(ready?.variants.map((variant) => variant.width)).toEqual([480, 960, 1600, 1800]);
    const folder = `public/media/${photo.id}/${ready?.checksum?.slice(0, 16) ?? ''}`;
    expect(ready?.variants[0]).toEqual({
      width: 480,
      key: `${folder}/480.jpg`,
      avifKey: `${folder}/480.avif`,
      webpKey: `${folder}/480.webp`,
    });
    expect([...env.files.publicObjects.keys()]).toHaveLength(12);
    expect(env.store.state.audit.at(-1)?.action).toBe('media.ready');
    expect(env.store.listing(LISTING_ID).version).toBe(2);
  });

  it('clears the upload, which still holds the camera metadata', async () => {
    const env = inMemoryMedia();
    const photo = queued(env, {}, bodyOf(JPEG_HEAD));
    await env.worker.processMedia(photo.id);
    expect(env.store.state.jobs).toEqual([
      {
        name: 'purge',
        objects: {
          privateKeys: [photo.storageKey],
          privatePrefixes: [],
          publicPrefixes: [],
          uploads: [],
        },
      },
    ]);
  });

  it('refuses a file whose bytes are not the declared type, for good', async () => {
    const env = inMemoryMedia();
    const photo = queued(env, { contentType: 'image/png' }, bodyOf(JPEG_HEAD));
    await env.worker.processMedia(photo.id);
    expect(env.store.file(photo.id)).toMatchObject({
      status: 'failed',
      failure: 'type_not_allowed',
    });
    expect(env.files.publicObjects.size).toBe(0);
    expect(env.store.state.jobs).toEqual([
      {
        name: 'purge',
        objects: {
          privateKeys: [photo.storageKey],
          privatePrefixes: [],
          publicPrefixes: [],
          uploads: [],
        },
      },
    ]);
    expect(env.store.state.audit.at(-1)?.action).toBe('media.failed');
  });

  it('refuses a file the image library cannot read', async () => {
    const env = inMemoryMedia();
    const photo = queued(env, {}, bodyOf(JPEG_HEAD, 'BROKEN'));
    await env.worker.processMedia(photo.id);
    expect(env.store.file(photo.id)).toMatchObject({ failure: 'image_unreadable' });
  });

  it('throws on storage trouble, so the queue tries again later', async () => {
    const env = inMemoryMedia();
    const photo = queued(env, {}, bodyOf(JPEG_HEAD));
    env.files.failReads = true;
    await expect(env.worker.processMedia(photo.id)).rejects.toThrow('storage is down');
    expect(env.store.file(photo.id)?.status).toBe('processing');
  });

  it('does nothing for a file no longer processing', async () => {
    const env = inMemoryMedia();
    const ready = mediaOf();
    env.store.addMedia(ready);
    await env.worker.processMedia(ready.id);
    expect(env.store.state.audit).toEqual([]);
    expect(env.store.state.jobs).toEqual([]);
  });

  it('clears what an earlier attempt wrote when the file is gone', async () => {
    const env = inMemoryMedia();
    const gone = mediaOf();
    await env.worker.processMedia(gone.id);
    expect(env.store.state.jobs).toEqual([{ name: 'purge', objects: writtenBy(gone.id) }]);
  });

  it('clears what it wrote when the file was removed meanwhile', async () => {
    const env = inMemoryMedia();
    const photo = queued(env, {}, bodyOf(JPEG_HEAD));
    env.files.afterPublicWrite = () => {
      env.store.state.media.delete(photo.id);
    };
    await env.worker.processMedia(photo.id);
    expect(env.store.state.jobs).toEqual([
      {
        name: 'purge',
        objects: writtenBy(photo.id),
      },
    ]);
  });
});

describe('a file processed twice or on a deleted house', () => {
  it('keeps the files of the run that finished first', async () => {
    const env = inMemoryMedia();
    const photo = queued(env, {}, bodyOf(JPEG_HEAD));
    await env.worker.processMedia(photo.id);
    const keys = [...env.files.publicObjects.keys()];
    // The queue hands the same job out again while the first run is still busy.
    env.store.addMedia({ ...photo, status: 'processing' });
    env.files.afterPublicWrite = () => {
      const done = env.store.file(photo.id);
      if (done !== undefined) env.store.addMedia({ ...done, status: 'ready' });
    };
    env.store.state.jobs = [];
    await env.worker.processMedia(photo.id);
    expect(env.store.state.jobs).toEqual([]);
    expect([...env.files.publicObjects.keys()]).toEqual(keys);
  });

  it('still settles and clears a file of a deleted house', async () => {
    const env = inMemoryMedia();
    env.store.addListing({ id: LISTING_ID, deleted: true });
    const photo = queued(env, {}, bodyOf(JPEG_HEAD));
    await env.worker.processMedia(photo.id);
    expect(env.store.file(photo.id)?.status).toBe('ready');
    const upload = mediaOf({ status: 'uploading', uploadId: 'upload-1' });
    env.store.addMedia(upload);
    env.time.now = new Date(MEDIA_AT.getTime() + 2 * 60 * 60_000);
    expect(await env.worker.pruneAbandonedUploads()).toBe(1);
  });

  it('is not found for staff', async () => {
    const env = inMemoryMedia();
    env.store.addListing({ id: LISTING_ID, deleted: true });
    await expect(env.useCases.listMedia(staffAs('owner'), LISTING_ID)).rejects.toThrow('listing');
  });
});

describe('processing a room', () => {
  it('writes the base, the low version and the tiles', async () => {
    const env = inMemoryMedia();
    env.images.size = { width: 8192, height: 4096 };
    const room = queued(env, { kind: 'panorama' }, bodyOf(JPEG_HEAD));
    await env.worker.processMedia(room.id);
    const ready = env.store.file(room.id);
    const folder = `public/media/${room.id}/${ready?.checksum?.slice(0, 16) ?? ''}`;
    expect(ready?.variants).toEqual([
      { width: 2048, key: `${folder}/base.jpg` },
      { width: 4096, key: `${folder}/low.jpg` },
    ]);
    expect(ready?.tiles).toEqual({
      folderKey: `${folder}/tiles`,
      levels: [
        { width: 4096, cols: 8, rows: 4 },
        { width: 8192, cols: 16, rows: 8 },
      ],
    });
    expect(env.files.publicObjects.has(`${folder}/tiles/1/0_0.jpg`)).toBe(true);
  });

  it('refuses an image that is not two to one', async () => {
    const env = inMemoryMedia();
    env.images.size = { width: 4000, height: 3000 };
    const room = queued(env, { kind: 'panorama' }, bodyOf(JPEG_HEAD));
    await env.worker.processMedia(room.id);
    expect(env.store.file(room.id)).toMatchObject({ failure: 'not_panorama' });
  });
});

describe('processing an agreement', () => {
  it('keeps a PDF private and makes it the current agreement', async () => {
    const env = inMemoryMedia();
    const older = mediaOf({ kind: 'document', isPrivate: true });
    env.store.addMedia(older);
    env.store.addListing({ id: LISTING_ID, ownerAgreementMediaId: older.id });
    const pdf = queued(
      env,
      { kind: 'document', contentType: 'application/pdf', isPrivate: true },
      bodyOf(PDF_HEAD),
    );
    await env.worker.processMedia(pdf.id);
    const ready = env.store.file(pdf.id);
    expect(ready?.documentKey).toMatch(
      new RegExp(`^private/media/${pdf.id}/[0-9a-f]{16}/document\\.pdf$`),
    );
    expect(env.files.privateObjects.get(ready?.documentKey ?? '')?.contentType).toBe(
      'application/pdf',
    );
    expect(env.files.publicObjects.size).toBe(0);
    expect(env.store.listing(LISTING_ID).ownerAgreementMediaId).toBe(pdf.id);
    expect(env.store.state.audit.at(-1)).toMatchObject({
      action: 'listing.agreement.replace',
      before: { ownerAgreementMediaId: older.id },
      after: { ownerAgreementMediaId: pdf.id },
    });
  });

  it('re-encodes a scanned image to JPEG', async () => {
    const env = inMemoryMedia();
    const scan = queued(env, { kind: 'document', isPrivate: true }, bodyOf(JPEG_HEAD));
    await env.worker.processMedia(scan.id);
    const key = env.store.file(scan.id)?.documentKey ?? '';
    expect(key).toMatch(/document\.jpg$/);
    expect(new TextDecoder().decode(env.files.privateObjects.get(key)?.body)).toBe('scan');
  });
});

describe('giving up on a file', () => {
  it('marks it failed and keeps the upload for a retry', async () => {
    const env = inMemoryMedia();
    const photo = queued(env, {}, bodyOf(JPEG_HEAD));
    await env.worker.failMedia(photo.id);
    expect(env.store.file(photo.id)).toMatchObject({
      status: 'failed',
      failure: 'processing_failed',
    });
    expect(env.store.state.jobs).toEqual([]);
    expect(env.files.privateObjects.has(photo.storageKey)).toBe(true);
  });

  it('leaves a file the worker finished alone', async () => {
    const env = inMemoryMedia();
    const ready = mediaOf();
    env.store.addMedia(ready);
    await env.worker.failMedia(ready.id);
    expect(env.store.file(ready.id)?.status).toBe('ready');
  });
});

describe('clearing stored files and abandoned uploads', () => {
  it('aborts uploads and removes private and public files', async () => {
    const env = inMemoryMedia();
    const uploadId = await env.storage.start('raw/a/b', 'image/jpeg');
    env.files.privateObjects.set('raw/a/b', { body: bodyOf(JPEG_HEAD), contentType: 'x' });
    env.files.privateObjects.set('private/media/b/h/document.pdf', {
      body: bodyOf(PDF_HEAD),
      contentType: 'x',
    });
    env.files.publicObjects.set('public/media/b/h/480.jpg', { body: bodyOf([]), contentType: 'x' });
    env.files.publicObjects.set('public/media/c/h/480.jpg', { body: bodyOf([]), contentType: 'x' });
    await env.worker.purgeStoredObjects({
      privateKeys: ['raw/a/b'],
      privatePrefixes: ['private/media/b/'],
      publicPrefixes: ['public/media/b/'],
      uploads: [{ key: 'raw/a/b', uploadId }],
    });
    expect(env.storage.aborted).toEqual([uploadId]);
    expect(env.files.privateObjects.size).toBe(0);
    expect([...env.files.publicObjects.keys()]).toEqual(['public/media/c/h/480.jpg']);
  });

  it('removes uploads left unfinished for an hour, and audits each', async () => {
    const env = inMemoryMedia();
    const old = mediaOf({ status: 'uploading', uploadId: 'upload-1' });
    const fresh = mediaOf({
      status: 'uploading',
      uploadId: 'upload-2',
      createdAt: new Date(MEDIA_AT.getTime() + 30 * 60_000),
    });
    env.store.addMedia(old);
    env.store.addMedia(fresh);
    env.store.addMedia(mediaOf());
    env.time.now = new Date(MEDIA_AT.getTime() + 61 * 60_000);
    expect(await env.worker.pruneAbandonedUploads()).toBe(1);
    expect(env.store.file(old.id)).toBeUndefined();
    expect(env.store.file(fresh.id)).toBeDefined();
    expect(env.store.state.jobs).toEqual([
      {
        name: 'purge',
        objects: {
          privateKeys: [old.storageKey],
          privatePrefixes: [],
          publicPrefixes: [`public/media/${old.id}/`],
          uploads: [{ key: old.storageKey, uploadId: 'upload-1' }],
        },
      },
    ]);
    expect(env.store.state.audit.at(-1)?.action).toBe('media.upload.abandon');
  });
});
