import { listings, media, tours, tourScenes } from '@uplink/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NewMedia } from '../../src/modules/media/application/ports.ts';
import { createDrizzleMediaListings } from '../../src/modules/media/infrastructure/drizzle-media-listings.ts';
import { createDrizzleMediaRepository } from '../../src/modules/media/infrastructure/drizzle-media-repository.ts';
import { createDrizzleTransactions } from '../../src/shared/infrastructure/drizzle-transactions.ts';
import { addHouse } from '../support/media-database.ts';
import { routeDatabase } from '../support/route-database.ts';

let env: Awaited<ReturnType<typeof routeDatabase>>;
let adapters: ReturnType<typeof build>;

const build = (db: (typeof env)['db']) => {
  const { transactions, executor } = createDrizzleTransactions(db);
  return {
    transactions,
    repository: createDrizzleMediaRepository(executor),
    listings: createDrizzleMediaListings(executor),
  };
};

beforeAll(async () => {
  env = await routeDatabase('media_repository');
  adapters = build(env.db);
});

afterAll(async () => {
  await env.close();
});

/** Inserts a file under the house lock, as every use case does. */
const insert = async (listingId: string, changes: Partial<NewMedia> = {}) => {
  const { transactions, repository, listings: houses } = adapters;
  return transactions.run(async () => {
    await houses.lockForMedia(listingId);
    const id = await repository.newId();
    const kind = changes.kind ?? 'photo';
    return repository.insert({
      id,
      listingId,
      kind,
      contentType: 'image/jpeg',
      bytes: 100,
      storageKey: `raw/${listingId}/${id}`,
      uploadId: 'upload-1',
      sortOrder: await repository.nextSortOrder(listingId, kind),
      isPrivate: kind === 'document',
      ...changes,
    });
  });
};

const ready = (id: string) =>
  adapters.transactions.run(async () => {
    await adapters.repository.changeStatus(id, 'uploading', { status: 'processing' });
    return adapters.repository.changeStatus(id, 'processing', {
      status: 'ready',
      width: 800,
      height: 600,
      checksum: 'a'.repeat(64),
      placeholder: 'AAAA',
      variants: [{ width: 480, key: 'public/media/x/480.jpg', avifKey: 'a', webpKey: 'w' }],
      tiles: null,
      documentKey: null,
    });
  });

describe('the media repository', () => {
  it('writes a new upload and reads it back as written', async () => {
    const house = await addHouse(env.db);
    const created = await insert(house);
    expect(created).toMatchObject({
      listingId: house,
      status: 'uploading',
      failure: null,
      sortOrder: 0,
      uploadId: 'upload-1',
      variants: [],
    });
    expect(await adapters.repository.findById(created.id)).toEqual(created);
  });

  it('moves a status only from the one expected, and clears the upload id', async () => {
    const house = await addHouse(env.db);
    const { id } = await insert(house);
    const { repository, transactions } = adapters;
    const wrong = await transactions.run(() =>
      repository.changeStatus(id, 'processing', { status: 'processing' }),
    );
    expect(wrong).toBeNull();
    const done = await ready(id);
    expect(done).toMatchObject({
      status: 'ready',
      uploadId: null,
      width: 800,
      placeholder: 'AAAA',
    });
    expect(done?.variants).toEqual([
      { width: 480, key: 'public/media/x/480.jpg', avifKey: 'a', webpKey: 'w' },
    ]);
    const failed = await transactions.run(async () => {
      const second = await insert(house);
      await repository.changeStatus(second.id, 'uploading', { status: 'processing' });
      return repository.changeStatus(second.id, 'processing', {
        status: 'failed',
        failure: 'image_unreadable',
      });
    });
    expect(failed).toMatchObject({ status: 'failed', failure: 'image_unreadable' });
  });

  it('counts files of a kind but not failed ones, and orders each kind on its own', async () => {
    const house = await addHouse(env.db);
    const photos = [await insert(house), await insert(house)];
    const room = await insert(house, { kind: 'panorama' });
    expect(room.sortOrder).toBe(0);
    expect(photos.map((photo) => photo.sortOrder)).toEqual([0, 1]);
    await env.db
      .update(media)
      .set({ status: 'failed', failure: 'image_unreadable' })
      .where(eq(media.id, photos[0]?.id ?? ''));
    expect(await adapters.repository.countActive(house, 'photo')).toBe(1);
    expect(await adapters.repository.nextSortOrder(house, 'photo')).toBe(2);
    const listed = await adapters.repository.listByListing(house);
    expect(listed.map(({ kind }) => kind)).toEqual(['photo', 'photo', 'panorama']);
  });

  it('saves a photo order in one statement', async () => {
    const house = await addHouse(env.db);
    const [a, b, c] = [await insert(house), await insert(house), await insert(house)];
    await adapters.transactions.run(async () => {
      await adapters.listings.lockForMedia(house);
      await adapters.repository.setPhotoOrder(house, [c.id, a.id, b.id]);
    });
    const listed = await adapters.repository.listByListing(house);
    expect(listed.map(({ id }) => id)).toEqual([c.id, a.id, b.id]);
  });

  it('knows a room a tour uses', async () => {
    const house = await addHouse(env.db);
    const room = await insert(house, { kind: 'panorama' });
    expect(await adapters.repository.isInTour(room.id)).toBe(false);
    const [tour] = await env.db.insert(tours).values({ listingId: house }).returning();
    await env.db.insert(tourScenes).values({
      tourId: tour?.id ?? '',
      key: 'living',
      mediaId: room.id,
      nameI18n: { ckb: 'هۆڵ' },
    });
    expect(await adapters.repository.isInTour(room.id)).toBe(true);
  });

  it('finds uploads left unfinished before a moment, oldest first', async () => {
    const house = await addHouse(env.db);
    const old = await insert(house);
    await insert(house);
    const longAgo = new Date('2020-01-01T00:00:00Z');
    await env.db.update(media).set({ createdAt: longAgo }).where(eq(media.id, old.id));
    const found = await adapters.repository.findAbandoned(new Date('2021-01-01T00:00:00Z'), 10);
    expect(found.map(({ id }) => id)).toEqual([old.id]);
  });

  it('removes a file', async () => {
    const house = await addHouse(env.db);
    const { id } = await insert(house);
    await adapters.transactions.run(() => adapters.repository.remove(id));
    expect(await adapters.repository.findById(id)).toBeNull();
  });
});

describe('the houses as media sees them', () => {
  it('locks a house, and treats a deleted one as missing', async () => {
    const house = await addHouse(env.db, { photographerId: null });
    const found = await adapters.transactions.run(() => adapters.listings.lockForMedia(house));
    expect(found).toEqual({
      id: house,
      status: 'draft',
      photographerId: null,
      ownerAgreementMediaId: null,
    });
    await env.db.update(listings).set({ deletedAt: new Date() }).where(eq(listings.id, house));
    expect(await adapters.listings.find(house)).toBeNull();
    expect(await adapters.transactions.run(() => adapters.listings.lockForMedia(house))).toBeNull();
  });

  it('sets the agreement and moves the version on', async () => {
    const house = await addHouse(env.db);
    const agreement = await insert(house, { kind: 'document', contentType: 'application/pdf' });
    const before = await adapters.listings.versionOf(house);
    await adapters.transactions.run(async () => {
      await adapters.listings.lockForMedia(house);
      await adapters.listings.setAgreement(house, agreement.id);
    });
    expect((await adapters.listings.find(house))?.ownerAgreementMediaId).toBe(agreement.id);
    expect(await adapters.listings.versionOf(house)).toBeGreaterThan(before);
  });
});
