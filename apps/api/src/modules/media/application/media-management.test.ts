import { describe, expect, it } from 'vitest';
import { staffAs } from '../../../../tests/support/area-fixtures.ts';
import { LISTING_ID, mediaOf } from '../../../../tests/support/media-fixtures.ts';
import { inMemoryMedia } from '../../../../tests/support/media-use-cases.ts';
import {
  ForbiddenError,
  NotFoundError,
  VersionConflictError,
} from '../../../shared/kernel/errors.ts';
import { MediaRuleError } from '../domain/media-errors.ts';

const owner = staffAs('owner');

const ruleOf = async (work: Promise<unknown>) => {
  try {
    await work;
  } catch (error) {
    if (error instanceof MediaRuleError) return error.rule;
    throw error;
  }
  return null;
};

const photos = (count: number) =>
  Array.from({ length: count }, (_, sortOrder) => mediaOf({ sortOrder }));

describe('removing a file', () => {
  it('removes it, clears its stored files once committed, and audits it', async () => {
    const { useCases, store } = inMemoryMedia();
    const room = mediaOf({ kind: 'panorama', uploadId: null });
    store.addMedia(room);
    await useCases.removeMedia(owner, room.id);
    expect(store.file(room.id)).toBeUndefined();
    expect(store.state.jobs).toEqual([
      {
        name: 'purge',
        objects: {
          privateKeys: [room.storageKey],
          privatePrefixes: [],
          publicPrefixes: [`public/media/${room.id}/`],
          uploads: [],
        },
      },
    ]);
    expect(store.state.audit.at(-1)).toMatchObject({ action: 'media.remove', after: null });
  });

  it('aborts an unfinished upload and keeps documents out of the public bucket', async () => {
    const { useCases, store } = inMemoryMedia();
    const agreement = mediaOf({
      kind: 'document',
      status: 'uploading',
      uploadId: 'upload-9',
      isPrivate: true,
    });
    store.addMedia(agreement);
    await useCases.removeMedia(owner, agreement.id);
    expect(store.state.jobs).toEqual([
      {
        name: 'purge',
        objects: {
          privateKeys: [agreement.storageKey],
          privatePrefixes: [`private/media/${agreement.id}/`],
          publicPrefixes: [],
          uploads: [{ key: agreement.storageKey, uploadId: 'upload-9' }],
        },
        afterSeconds: 600,
      },
    ]);
  });

  it('keeps five ready photos on a published house', async () => {
    const { useCases, store } = inMemoryMedia();
    store.addListing({ id: LISTING_ID, status: 'published' });
    const five = photos(5);
    for (const photo of five) store.addMedia(photo);
    const [first] = five;
    expect(await ruleOf(useCases.removeMedia(owner, first?.id ?? ''))).toBe('photos_below_minimum');
    expect(store.state.jobs).toEqual([]);
    const sixth = mediaOf({ sortOrder: 5 });
    store.addMedia(sixth);
    await useCases.removeMedia(owner, sixth.id);
    expect(store.file(sixth.id)).toBeUndefined();
  });

  it('keeps the current agreement and rooms in the tour', async () => {
    const { useCases, store } = inMemoryMedia();
    const agreement = mediaOf({ kind: 'document', isPrivate: true });
    store.addMedia(agreement);
    store.addListing({ id: LISTING_ID, ownerAgreementMediaId: agreement.id });
    expect(await ruleOf(useCases.removeMedia(owner, agreement.id))).toBe('agreement_in_use');
    const room = mediaOf({ kind: 'panorama' });
    store.addMedia(room);
    store.inTour.add(room.id);
    expect(await ruleOf(useCases.removeMedia(owner, room.id))).toBe('panorama_in_tour');
  });

  it('lets only those who edit houses remove an agreement', async () => {
    const { useCases, store } = inMemoryMedia();
    store.addListing({ id: LISTING_ID, photographerId: 'photographer-1' });
    const agreement = mediaOf({ kind: 'document', isPrivate: true });
    store.addMedia(agreement);
    await expect(
      useCases.removeMedia(staffAs('photographer', 'photographer-1'), agreement.id),
    ).rejects.toThrow(ForbiddenError);
    const photo = mediaOf();
    store.addMedia(photo);
    await useCases.removeMedia(staffAs('photographer', 'photographer-1'), photo.id);
    expect(store.file(photo.id)).toBeUndefined();
  });
});

describe('ordering photos', () => {
  it('saves a new order over the house version read, and audits it', async () => {
    const { useCases, store } = inMemoryMedia();
    const [a, b, c] = photos(3).map((photo) => {
      store.addMedia(photo);
      return photo.id;
    });
    const order = [c ?? '', a ?? '', b ?? ''];
    const saved = await useCases.reorderPhotos(owner, {
      listingId: LISTING_ID,
      version: 1,
      photoIds: order,
    });
    expect(saved.photos.map((photo) => photo.id)).toEqual(order);
    expect(saved.version).toBe(4);
    expect(store.state.audit.at(-1)).toMatchObject({
      action: 'media.reorder',
      after: { photoIds: order },
    });
  });

  it('writes nothing when the order is the same', async () => {
    const { useCases, store } = inMemoryMedia();
    const ids = photos(2).map((photo) => {
      store.addMedia(photo);
      return photo.id;
    });
    const saved = await useCases.reorderPhotos(owner, {
      listingId: LISTING_ID,
      version: 1,
      photoIds: ids,
    });
    expect(saved.version).toBe(1);
    expect(store.state.audit).toEqual([]);
  });

  it('refuses an old version and an order that misses a photo', async () => {
    const { useCases, store } = inMemoryMedia();
    const ids = photos(2).map((photo) => {
      store.addMedia(photo);
      return photo.id;
    });
    store.addMedia(mediaOf({ status: 'processing', sortOrder: 9 }));
    await expect(
      useCases.reorderPhotos(owner, { listingId: LISTING_ID, version: 0, photoIds: ids }),
    ).rejects.toThrow(VersionConflictError);
    expect(
      await ruleOf(
        useCases.reorderPhotos(owner, {
          listingId: LISTING_ID,
          version: 1,
          photoIds: ids.slice(1),
        }),
      ),
    ).toBe('photo_order_incomplete');
  });

  it('keeps photographers to their own houses', async () => {
    const { useCases } = inMemoryMedia();
    await expect(
      useCases.reorderPhotos(staffAs('photographer', 'photographer-1'), {
        listingId: LISTING_ID,
        version: 1,
        photoIds: [],
      }),
    ).rejects.toThrow(ForbiddenError);
  });
});

describe('listing and opening files', () => {
  it('shows every file to editors, and hides documents from the rest', async () => {
    const { useCases, store } = inMemoryMedia();
    store.addListing({ id: LISTING_ID, photographerId: 'photographer-1' });
    const photo = mediaOf();
    const agreement = mediaOf({ kind: 'document', isPrivate: true });
    store.addMedia(photo);
    store.addMedia(agreement);
    const ids = async (context: ReturnType<typeof staffAs>) =>
      (await useCases.listMedia(context, LISTING_ID)).map((file) => file.id);
    expect(await ids(staffAs('agent'))).toEqual([photo.id, agreement.id]);
    expect(await ids(staffAs('viewer'))).toEqual([photo.id]);
    expect(await ids(staffAs('photographer', 'photographer-1'))).toEqual([photo.id]);
    await expect(useCases.listMedia(staffAs('photographer', 'other'), LISTING_ID)).rejects.toThrow(
      ForbiddenError,
    );
  });

  it('signs a five-minute download of the agreement and audits each opening', async () => {
    const { useCases, store } = inMemoryMedia();
    const agreement = mediaOf({
      kind: 'document',
      isPrivate: true,
      documentKey: 'private/media/x/abc/document.pdf',
    });
    store.addMedia(agreement);
    const link = await useCases.openDocument(owner, agreement.id);
    expect(link.url).toContain('private/media/x/abc/document.pdf');
    expect(link.url).toContain('name=agreement.pdf');
    expect(link.expiresAt.toISOString()).toBe('2026-12-24T10:05:00.000Z');
    expect(store.state.audit.at(-1)).toMatchObject({
      action: 'media.document.open',
      entityId: agreement.id,
    });
  });

  it('opens documents only, only when ready, only for editors', async () => {
    const { useCases, store } = inMemoryMedia();
    const photo = mediaOf();
    const processing = mediaOf({ kind: 'document', status: 'processing', isPrivate: true });
    const ready = mediaOf({ kind: 'document', isPrivate: true, documentKey: 'private/k.pdf' });
    for (const file of [photo, processing, ready]) store.addMedia(file);
    expect(await ruleOf(useCases.openDocument(owner, photo.id))).toBe('not_a_document');
    expect(await ruleOf(useCases.openDocument(owner, processing.id))).toBe('not_a_document');
    await expect(useCases.openDocument(staffAs('viewer'), ready.id)).rejects.toThrow(
      ForbiddenError,
    );
    await expect(useCases.openDocument(owner, mediaOf().id)).rejects.toThrow(NotFoundError);
  });
});
