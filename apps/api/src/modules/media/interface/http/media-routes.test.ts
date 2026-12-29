import {
  documentLinkSchema,
  mediaUploadLinksSchema,
  mediaUploadSchema,
  photoOrderSchema,
  staffMediaSchema,
} from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import { STAFF_ID } from '../../../../../tests/support/area-fixtures.ts';
import { inMemoryApp } from '../../../../../tests/support/in-memory-app.ts';
import { LISTING_ID, mediaOf } from '../../../../../tests/support/media-fixtures.ts';

const AS_OWNER = { 'X-Test-Staff': 'owner' };
const JSON_BODY = { ...AS_OWNER, 'Content-Type': 'application/json' };

const send = (
  app: ReturnType<typeof inMemoryApp>['app'],
  method: string,
  path: string,
  body?: unknown,
) =>
  app.request(path, {
    method,
    headers: body === undefined ? AS_OWNER : JSON_BODY,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const PRIVATE_FIELDS = ['storageKey', 'uploadId', 'documentKey', 'checksum', 'tiles', 'isPrivate'];

describe('staff media routes', () => {
  it('need a signed-in staff member', async () => {
    const { app } = inMemoryApp();
    expect((await app.request(`/v1/staff/listings/${LISTING_ID}/media`)).status).toBe(401);
  });

  it('start an upload and answer the signed parts', async () => {
    const { app } = inMemoryApp();
    const res = await send(app, 'POST', `/v1/staff/listings/${LISTING_ID}/media/uploads`, {
      kind: 'photo',
      contentType: 'image/jpeg',
      bytes: 1000,
    });
    expect(res.status).toBe(201);
    const upload = mediaUploadSchema.parse(await res.json());
    expect(upload.media).toMatchObject({ status: 'uploading', kind: 'photo', bytes: 1000 });
    expect(upload.parts).toHaveLength(1);
  });

  it('start an agreement upload as a private document', async () => {
    const { app, memory } = inMemoryApp();
    const res = await send(app, 'POST', `/v1/staff/listings/${LISTING_ID}/agreement/uploads`, {
      contentType: 'application/pdf',
      bytes: 1000,
    });
    expect(res.status).toBe(201);
    const { media } = mediaUploadSchema.parse(await res.json());
    expect(media.kind).toBe('document');
    expect(memory.media.store.file(media.id)?.isPrivate).toBe(true);
  });

  it('refuse an unknown field and a kind the route does not take', async () => {
    const { app } = inMemoryApp();
    const path = `/v1/staff/listings/${LISTING_ID}/media/uploads`;
    const base = { contentType: 'image/jpeg', bytes: 10 };
    expect((await send(app, 'POST', path, { ...base, kind: 'document' })).status).toBe(400);
    expect((await send(app, 'POST', path, { ...base, kind: 'photo', key: 'x' })).status).toBe(400);
  });

  it('answer a broken rule with its name', async () => {
    const { app } = inMemoryApp();
    const res = await send(app, 'POST', `/v1/staff/listings/${LISTING_ID}/media/uploads`, {
      kind: 'photo',
      contentType: 'application/pdf',
      bytes: 10,
    });
    expect(res.status).toBe(422);
    const body = (await res.json()) as { error: { code: string; details: { rule: string } } };
    expect(body.error).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: { rule: 'type_not_allowed' },
    });
  });

  it('list files with public URLs and never a storage key', async () => {
    const { app, memory } = inMemoryApp();
    const photo = mediaOf({
      variants: [{ width: 480, key: 'public/media/x/abc/480.jpg', avifKey: 'a', webpKey: 'w' }],
      checksum: 'f'.repeat(64),
    });
    const agreement = mediaOf({
      kind: 'document',
      isPrivate: true,
      documentKey: 'private/media/y/abc/document.pdf',
      variants: [{ width: 1, key: 'private/should-not-show' }],
    });
    memory.media.store.addMedia(photo);
    memory.media.store.addMedia(agreement);
    const res = await send(app, 'GET', `/v1/staff/listings/${LISTING_ID}/media`);
    expect(res.status).toBe(200);
    const text = await res.text();
    const files = staffMediaSchema.array().parse(JSON.parse(text));
    expect(files[0]?.variants).toEqual([
      { width: 480, url: 'https://media.example.com/public/media/x/abc/480.jpg' },
    ]);
    expect(files[1]?.variants).toEqual([]);
    for (const field of PRIVATE_FIELDS) expect(text).not.toContain(`"${field}"`);
    expect(text).not.toContain('private/');
    expect(text).not.toContain('raw/');
  });

  it('finish, retry, order, open and remove', async () => {
    const { app, memory } = inMemoryApp();
    const { store, storage } = memory.media;
    const started = mediaUploadSchema.parse(
      await (
        await send(app, 'POST', `/v1/staff/listings/${LISTING_ID}/media/uploads`, {
          kind: 'photo',
          contentType: 'image/jpeg',
          bytes: 10,
        })
      ).json(),
    );
    const links = await send(app, 'POST', `/v1/staff/media/${started.media.id}/links`, {});
    expect(mediaUploadLinksSchema.parse(await links.json()).parts).toHaveLength(1);
    storage.sendParts(store.file(started.media.id)?.uploadId ?? '', [{ number: 1, size: 10 }]);
    const done = await send(app, 'POST', `/v1/staff/media/${started.media.id}/complete`, {});
    expect(staffMediaSchema.parse(await done.json()).status).toBe('processing');

    const failed = mediaOf({ status: 'failed', failure: 'processing_failed' });
    store.addMedia(failed);
    const retried = await send(app, 'POST', `/v1/staff/media/${failed.id}/retry`, {});
    expect(staffMediaSchema.parse(await retried.json()).status).toBe('processing');

    const [a, b] = [mediaOf({ sortOrder: 0 }), mediaOf({ sortOrder: 1 })];
    store.addMedia(a);
    store.addMedia(b);
    const version = store.listing(LISTING_ID).version;
    const ordered = await send(app, 'PUT', `/v1/staff/listings/${LISTING_ID}/media/order`, {
      version,
      photoIds: [b.id, a.id],
    });
    expect(photoOrderSchema.parse(await ordered.json()).photos.map(({ id }) => id)).toEqual([
      b.id,
      a.id,
    ]);

    const agreement = mediaOf({ kind: 'document', isPrivate: true, documentKey: 'private/d.pdf' });
    store.addMedia(agreement);
    const link = await send(app, 'GET', `/v1/staff/media/${agreement.id}/document`);
    expect(documentLinkSchema.parse(await link.json()).url).toContain('private/d.pdf');

    const removed = await send(app, 'DELETE', `/v1/staff/media/${a.id}`);
    expect(removed.status).toBe(204);
    expect(await removed.text()).toBe('');
  });

  it('count writes per member, not reads', async () => {
    const { app, hits } = inMemoryApp();
    await send(app, 'GET', `/v1/staff/listings/${LISTING_ID}/media`);
    await send(app, 'POST', `/v1/staff/listings/${LISTING_ID}/media/uploads`, {
      kind: 'photo',
      contentType: 'image/jpeg',
      bytes: 10,
    });
    await send(app, 'DELETE', `/v1/staff/media/${mediaOf().id}`);
    await send(app, 'POST', `/v1/staff/media/${mediaOf().id}/links`, {});
    expect(hits.map(({ rule, subject }) => [rule.name, subject])).toEqual([
      ['staffMedia.member', STAFF_ID],
      ['staffMedia.member', STAFF_ID],
      ['staffMedia.member', STAFF_ID],
    ]);
  });

  it('refuse writes over the limit', async () => {
    const { app } = inMemoryApp(0);
    const res = await send(app, 'DELETE', `/v1/staff/media/${mediaOf().id}`);
    expect(res.status).toBe(429);
  });
});
