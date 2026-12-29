import { describe, expect, it } from 'vitest';
import { staffAs } from '../../../../tests/support/area-fixtures.ts';
import { LISTING_ID, mediaOf } from '../../../../tests/support/media-fixtures.ts';
import { inMemoryMedia } from '../../../../tests/support/media-use-cases.ts';
import { ForbiddenError, NotFoundError } from '../../../shared/kernel/errors.ts';
import { MediaRuleError } from '../domain/media-errors.ts';

const MIB = 1024 * 1024;
const owner = staffAs('owner');
const photo = { listingId: LISTING_ID, kind: 'photo', contentType: 'image/jpeg' } as const;

const ruleOf = async (work: Promise<unknown>) => {
  try {
    await work;
  } catch (error) {
    if (error instanceof MediaRuleError) return error.rule;
    throw error;
  }
  return null;
};

describe('starting an upload', () => {
  it('opens one signed part per 8 MiB under a key the API chose', async () => {
    const { useCases, store, storage } = inMemoryMedia();
    const started = await useCases.startUpload(owner, { ...photo, bytes: 20 * MIB });
    expect(started.partSize).toBe(8 * MIB);
    expect(started.parts.map((part) => part.number)).toEqual([1, 2, 3]);
    expect(started.parts.map((part) => new URL(part.url).searchParams.get('size'))).toEqual([
      String(8 * MIB),
      String(8 * MIB),
      String(4 * MIB),
    ]);
    expect(started.expiresAt.toISOString()).toBe('2026-12-24T10:15:00.000Z');
    expect(started.media).toMatchObject({ status: 'uploading', kind: 'photo', sortOrder: 0 });
    expect(started.media.storageKey).toBe(`raw/${LISTING_ID}/${started.media.id}`);
    const upload = storage.uploads.get(started.media.uploadId ?? '');
    expect(upload).toMatchObject({ key: started.media.storageKey, contentType: 'image/jpeg' });
    expect(store.state.audit.map((entry) => entry.action)).toEqual(['media.upload.start']);
    // A file being sent is not part of the house yet: its version stays.
    expect(store.listing(LISTING_ID).version).toBe(1);
  });

  it('locks the house before writing the file', async () => {
    const { useCases, store } = inMemoryMedia();
    const { media } = await useCases.startUpload(owner, { ...photo, bytes: 10 });
    expect(store.steps).toEqual([`lock ${LISTING_ID}`, `insert ${media.id}`]);
  });

  it('checks again after the storage answered, and throws the opened upload away', async () => {
    const { useCases, store, storage, settled } = inMemoryMedia();
    storage.whileWaiting = () => {
      store.addListing({ id: LISTING_ID, status: 'archived' });
    };
    expect(await ruleOf(useCases.startUpload(owner, { ...photo, bytes: 10 }))).toBe(
      'listing_archived',
    );
    await settled();
    expect(storage.aborted).toHaveLength(1);
    expect(store.state.media.size).toBe(0);
  });

  it('puts each new file after the others of its kind', async () => {
    const { useCases, store } = inMemoryMedia();
    store.addMedia(mediaOf({ sortOrder: 4 }));
    const { media } = await useCases.startUpload(owner, { ...photo, bytes: 10 });
    expect(media.sortOrder).toBe(5);
  });

  it('refuses a type the kind does not take, and opens nothing', async () => {
    const { useCases, storage, store } = inMemoryMedia();
    const pdf = { ...photo, contentType: 'application/pdf', bytes: 10 } as const;
    expect(await ruleOf(useCases.startUpload(owner, pdf))).toBe('type_not_allowed');
    expect(storage.uploads.size).toBe(0);
    expect(store.state.media.size).toBe(0);
  });

  it('refuses a file past the limit of its kind', async () => {
    const { useCases } = inMemoryMedia();
    expect(await ruleOf(useCases.startUpload(owner, { ...photo, bytes: 40 * MIB + 1 }))).toBe(
      'file_too_large',
    );
  });

  it('refuses one photo too many, but not after a failed one', async () => {
    const { useCases, store } = inMemoryMedia();
    for (let index = 0; index < 39; index++) store.addMedia(mediaOf({ sortOrder: index }));
    store.addMedia(mediaOf({ status: 'failed', failure: 'image_unreadable', sortOrder: 39 }));
    await useCases.startUpload(owner, { ...photo, bytes: 10 });
    expect(await ruleOf(useCases.startUpload(owner, { ...photo, bytes: 10 }))).toBe(
      'too_many_files',
    );
  });

  it('refuses files for an archived house', async () => {
    const { useCases, store } = inMemoryMedia();
    store.addListing({ id: LISTING_ID, status: 'archived' });
    expect(await ruleOf(useCases.startUpload(owner, { ...photo, bytes: 10 }))).toBe(
      'listing_archived',
    );
  });

  it('answers not found for a house that is not there', async () => {
    const { useCases } = inMemoryMedia();
    const elsewhere = { ...photo, listingId: '00000000-0000-7000-8000-00000000ffff', bytes: 10 };
    await expect(useCases.startUpload(owner, elsewhere)).rejects.toThrow(NotFoundError);
  });

  it('lets a photographer send photos only to houses given to them', async () => {
    const { useCases, store } = inMemoryMedia();
    const photographer = staffAs('photographer', 'photographer-1');
    await expect(useCases.startUpload(photographer, { ...photo, bytes: 10 })).rejects.toThrow(
      ForbiddenError,
    );
    store.addListing({ id: LISTING_ID, photographerId: 'photographer-1' });
    await expect(
      useCases.startUpload(photographer, { ...photo, bytes: 10 }),
    ).resolves.toBeDefined();
  });

  it('keeps the owner agreement to those who edit houses', async () => {
    const { useCases, store } = inMemoryMedia();
    store.addListing({ id: LISTING_ID, photographerId: 'photographer-1' });
    const agreement = {
      listingId: LISTING_ID,
      kind: 'document',
      contentType: 'application/pdf',
      bytes: 10,
    } as const;
    for (const [role, id] of [
      ['photographer', 'photographer-1'],
      ['viewer', 'viewer-1'],
    ] as const) {
      await expect(useCases.startUpload(staffAs(role, id), agreement)).rejects.toThrow(
        ForbiddenError,
      );
    }
    const { media } = await useCases.startUpload(staffAs('agent'), agreement);
    expect(media.isPrivate).toBe(true);
  });

  it('throws away the opened upload when the write is undone', async () => {
    const { useCases, store, storage, settled } = inMemoryMedia();
    store.failAudit = true;
    await expect(useCases.startUpload(owner, { ...photo, bytes: 10 })).rejects.toThrow(
      'audit is down',
    );
    await settled();
    expect(storage.aborted).toHaveLength(1);
    expect(store.state.media.size).toBe(0);
  });
});

const startAndSend = async (env: ReturnType<typeof inMemoryMedia>, bytes: number) => {
  const started = await env.useCases.startUpload(owner, { ...photo, bytes });
  const uploadId = started.media.uploadId ?? '';
  return { started, uploadId };
};

describe('finishing an upload', () => {
  it('joins the parts, hands the file to the worker and audits it', async () => {
    const env = inMemoryMedia();
    const { started, uploadId } = await startAndSend(env, 8 * MIB + 3);
    env.storage.sendParts(uploadId, [
      { number: 1, size: 8 * MIB },
      { number: 2, size: 3 },
    ]);
    const done = await env.useCases.completeUpload(owner, started.media.id);
    expect(done).toMatchObject({ status: 'processing', uploadId: null });
    expect(env.storage.completed).toEqual([uploadId]);
    expect(env.store.state.jobs).toEqual([{ name: 'process', mediaId: started.media.id }]);
    expect(env.store.state.audit.at(-1)?.action).toBe('media.upload.complete');
  });

  it('refuses parts that do not add up, and leaves the upload open', async () => {
    const env = inMemoryMedia();
    const { started, uploadId } = await startAndSend(env, 100);
    env.storage.sendParts(uploadId, [{ number: 1, size: 99 }]);
    expect(await ruleOf(env.useCases.completeUpload(owner, started.media.id))).toBe(
      'upload_incomplete',
    );
    expect(env.store.file(started.media.id)?.status).toBe('uploading');
    expect(env.storage.completed).toEqual([]);
    expect(env.store.state.jobs).toEqual([]);
  });

  it('finishes again when the parts were joined but the write was lost', async () => {
    const env = inMemoryMedia();
    const { started, uploadId } = await startAndSend(env, 100);
    env.storage.sendParts(uploadId, [{ number: 1, size: 100 }]);
    env.store.failAudit = true;
    await expect(env.useCases.completeUpload(owner, started.media.id)).rejects.toThrow(
      'audit is down',
    );
    env.store.failAudit = false;
    expect(env.store.file(started.media.id)?.status).toBe('uploading');
    const done = await env.useCases.completeUpload(owner, started.media.id);
    expect(done.status).toBe('processing');
    expect(env.storage.completed).toEqual([uploadId]);
    expect(env.store.state.jobs).toEqual([{ name: 'process', mediaId: started.media.id }]);
  });

  // `timed out`: our wait ran out, but the storage may still finish the join.
  it.each([undefined, new Error('timed out')])(
    'clears a file removed while the storage joins it only later (join error: %s)',
    async (failure) => {
      const env = inMemoryMedia();
      const { started, uploadId } = await startAndSend(env, 100);
      env.storage.sendParts(uploadId, [{ number: 1, size: 100 }]);
      const { complete } = env.storage;
      Object.assign(env.storage, {
        complete: async (key: string, id: string) => {
          await env.useCases.removeMedia(owner, started.media.id);
          if (failure !== undefined) throw failure;
          await complete(key, id);
        },
      });
      await expect(env.useCases.completeUpload(owner, started.media.id)).rejects.toThrow(
        failure ?? NotFoundError,
      );
      const { storageKey } = started.media;
      const objects: unknown = expect.objectContaining({ privateKeys: [storageKey] });
      expect(env.store.state.jobs).toEqual([{ name: 'purge', objects, afterSeconds: 600 }]);
    },
  );

  it('leaves a file whose join failed to be finished again', async () => {
    const env = inMemoryMedia();
    const { started, uploadId } = await startAndSend(env, 100);
    env.storage.sendParts(uploadId, [{ number: 1, size: 100 }]);
    Object.assign(env.storage, { complete: () => Promise.reject(new Error('timed out')) });
    await expect(env.useCases.completeUpload(owner, started.media.id)).rejects.toThrow('timed out');
    expect(env.store.file(started.media.id)?.status).toBe('uploading');
    expect(env.store.state.jobs).toEqual([]);
  });

  it('refuses a second finish', async () => {
    const env = inMemoryMedia();
    const { started, uploadId } = await startAndSend(env, 100);
    env.storage.sendParts(uploadId, [{ number: 1, size: 100 }]);
    await env.useCases.completeUpload(owner, started.media.id);
    expect(await ruleOf(env.useCases.completeUpload(owner, started.media.id))).toBe(
      'not_uploading',
    );
  });

  it('answers not found for a file that is not there', async () => {
    const { useCases } = inMemoryMedia();
    await expect(useCases.completeUpload(owner, mediaOf().id)).rejects.toThrow(NotFoundError);
  });

  it('checks who finishes it, like who started it', async () => {
    const env = inMemoryMedia();
    const { started } = await startAndSend(env, 100);
    await expect(env.useCases.completeUpload(staffAs('viewer'), started.media.id)).rejects.toThrow(
      ForbiddenError,
    );
  });
});

describe('retrying a file', () => {
  it('sends a file the worker gave up on back to it', async () => {
    const { useCases, store } = inMemoryMedia();
    const failed = mediaOf({ status: 'failed', failure: 'processing_failed' });
    store.addMedia(failed);
    const retried = await useCases.retryMedia(owner, failed.id);
    expect(retried).toMatchObject({ status: 'processing', failure: null });
    expect(store.state.jobs).toEqual([{ name: 'process', mediaId: failed.id }]);
    expect(store.state.audit.at(-1)?.action).toBe('media.retry');
  });

  it('refuses a file that was refused for what it is', async () => {
    const { useCases, store } = inMemoryMedia();
    const refused = mediaOf({ status: 'failed', failure: 'type_not_allowed' });
    store.addMedia(refused);
    expect(await ruleOf(useCases.retryMedia(owner, refused.id))).toBe('not_retryable');
  });
});
