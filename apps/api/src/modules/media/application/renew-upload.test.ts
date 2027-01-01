import { describe, expect, it } from 'vitest';
import { staffAs } from '../../../../tests/support/area-fixtures.ts';
import { LISTING_ID, MEDIA_AT, mediaOf } from '../../../../tests/support/media-fixtures.ts';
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

const startAndSend = async (env: ReturnType<typeof inMemoryMedia>, bytes: number) => {
  const started = await env.useCases.startUpload(owner, { ...photo, bytes });
  const uploadId = started.media.uploadId ?? '';
  return { started, uploadId };
};

describe('renewing the links of an upload', () => {
  const later = (env: ReturnType<typeof inMemoryMedia>, minutes: number) => {
    env.time.now = new Date(MEDIA_AT.getTime() + minutes * 60_000);
  };

  it('signs only the parts not sent yet, with the same sizes', async () => {
    const env = inMemoryMedia();
    const { started, uploadId } = await startAndSend(env, 16 * MIB + 3);
    env.storage.sendParts(uploadId, [{ number: 2, size: 8 * MIB }]);
    later(env, 20);
    const renewed = await env.useCases.renewUpload(owner, started.media.id);
    expect(renewed.partSize).toBe(8 * MIB);
    const sizeOf = (url: string) => new URL(url).searchParams.get('size');
    expect(renewed.parts.map(({ number, url }) => [number, sizeOf(url)])).toEqual([
      [1, String(8 * MIB)],
      [3, '3'],
    ]);
    expect(renewed.expiresAt.toISOString()).toBe('2026-12-24T10:35:00.000Z');
  });

  it('answers no parts when everything is sent, joined or not', async () => {
    const env = inMemoryMedia();
    const { started, uploadId } = await startAndSend(env, 100);
    env.storage.sendParts(uploadId, [{ number: 1, size: 100 }]);
    expect((await env.useCases.renewUpload(owner, started.media.id)).parts).toEqual([]);
    await env.storage.complete(started.media.storageKey, uploadId);
    expect((await env.useCases.renewUpload(owner, started.media.id)).parts).toEqual([]);
  });

  it('refuses a file no longer being sent, and an upload about to be cleared', async () => {
    const env = inMemoryMedia();
    const ready = mediaOf();
    env.store.addMedia(ready);
    expect(await ruleOf(env.useCases.renewUpload(owner, ready.id))).toBe('not_uploading');
    const { started } = await startAndSend(env, 100);
    later(env, 60);
    expect(await ruleOf(env.useCases.renewUpload(owner, started.media.id))).toBe('upload_expired');
  });

  it('checks who asks, like the start does', async () => {
    const env = inMemoryMedia();
    env.store.addListing({ id: LISTING_ID, photographerId: 'photographer-1' });
    const { started } = await startAndSend(env, 100);
    const { renewUpload } = env.useCases;
    await expect(renewUpload(staffAs('viewer'), started.media.id)).rejects.toThrow(ForbiddenError);
    const agreement = mediaOf({ kind: 'document', status: 'uploading', isPrivate: true });
    env.store.addMedia(agreement);
    await expect(
      renewUpload(staffAs('photographer', 'photographer-1'), agreement.id),
    ).rejects.toThrow(ForbiddenError);
    await expect(renewUpload(owner, mediaOf().id)).rejects.toThrow(NotFoundError);
  });
});
