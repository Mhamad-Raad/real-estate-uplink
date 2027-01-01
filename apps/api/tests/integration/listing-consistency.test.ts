import { areas, listings, media } from '@uplink/db';
import { eq, sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { as, houseIn, listingDatabase, uniqueWord } from '../support/listing-database.ts';
import { AGENT } from '../support/route-database.ts';

const database = await listingDatabase('listing_consistency');
const { db, useCases, writes, transactions, versionOf, stampOf, addPhoto, addNeighbourhood } =
  database;
afterAll(database.close);

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const newHouse = () => useCases.createListing(as(AGENT), houseIn(uniqueWord()));

/** The SQLSTATE of a failed query, which drizzle wraps once; 23001 is a restrict violation. */
const sqlStateOf = async (query: Promise<unknown>) => {
  try {
    await query;
    return 'none';
  } catch (error) {
    const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
    return typeof cause === 'object' && cause !== null && 'code' in cause ? cause.code : 'unknown';
  }
};

describe('a house and its area', () => {
  it('holds the area while a house is saved into it, so an archive waits', async () => {
    const areaId = await addNeighbourhood(uniqueWord());
    const order: string[] = [];
    let archive: Promise<unknown> = Promise.resolve();
    await transactions.run(async () => {
      expect(await writes.areas.lockForListing(areaId)).toMatchObject({ archivedAt: null });
      archive = db
        .update(areas)
        .set({ archivedAt: new Date() })
        .where(eq(areas.id, areaId))
        .then(() => order.push('archived'));
      await pause(300);
      order.push('saved');
    });
    await archive;
    expect(order).toEqual(['saved', 'archived']);
  });

  it('refuses a house in an area archived before the save', async () => {
    const areaId = await addNeighbourhood(uniqueWord());
    await db.update(areas).set({ archivedAt: new Date() }).where(eq(areas.id, areaId));
    await expect(
      useCases.createListing(as(AGENT), houseIn(uniqueWord(), { areaId })),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED', details: { rule: 'area_archived' } });
  });
});

describe('the media trigger', () => {
  it('bumps the version and the change time when a ready photo changes', async () => {
    const house = await newHouse();
    const before = await stampOf(house.id);
    const photoId = await addPhoto(house.id);
    const added = await stampOf(house.id);
    expect(added.version).toBe(2);
    expect(added.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime());
    await db.update(media).set({ sortOrder: 3 }).where(eq(media.id, photoId));
    expect(await versionOf(house.id)).toBe(3);
    await db.update(media).set({ sortOrder: 3 }).where(eq(media.id, photoId));
    expect(await versionOf(house.id)).toBe(3);
    await db.update(media).set({ bytes: 1234, checksum: 'abc' }).where(eq(media.id, photoId));
    expect(await versionOf(house.id)).toBe(3);
    const failed = { status: 'failed', failure: 'processing_failed' } as const;
    await db.update(media).set(failed).where(eq(media.id, photoId));
    expect(await versionOf(house.id)).toBe(4);
    await db.update(media).set({ status: 'ready', failure: null }).where(eq(media.id, photoId));
    await db.delete(media).where(eq(media.id, photoId));
    expect(await versionOf(house.id)).toBe(6);
  });

  it('bumps the version when a ready photo turns private, and no longer shows it', async () => {
    const house = await newHouse();
    const [hidden, shown] = [await addPhoto(house.id), await addPhoto(house.id)];
    const before = await versionOf(house.id);
    await db.update(media).set({ isPrivate: true }).where(eq(media.id, hidden));
    expect(await versionOf(house.id)).toBe(before + 1);
    const view = await useCases.getListing(as(AGENT), house.id);
    expect(view.listing.photoIds).toEqual([shown]);
    expect(view.photos.map(({ id }) => id)).toEqual([shown]);
  });

  it('leaves the version alone while an upload is in progress, until it is ready', async () => {
    const house = await newHouse();
    const photoId = await addPhoto(house.id, 'uploading');
    await db.update(media).set({ status: 'processing' }).where(eq(media.id, photoId));
    await db.update(media).set({ bytes: 99, sortOrder: 2 }).where(eq(media.id, photoId));
    expect(await versionOf(house.id)).toBe(1);
    await db.update(media).set({ status: 'ready' }).where(eq(media.id, photoId));
    expect(await versionOf(house.id)).toBe(2);
    const dropped = await addPhoto(house.id, 'processing');
    await db.delete(media).where(eq(media.id, dropped));
    expect(await versionOf(house.id)).toBe(2);
  });

  it('bumps both houses once when a photo moves, and neither for a loose file', async () => {
    const [from, to] = [await newHouse(), await newHouse()];
    const photoId = await addPhoto(from.id);
    await db.update(media).set({ listingId: to.id }).where(eq(media.id, photoId));
    expect([await versionOf(from.id), await versionOf(to.id)]).toEqual([3, 2]);
    await db.update(media).set({ listingId: null }).where(eq(media.id, photoId));
    expect([await versionOf(from.id), await versionOf(to.id)]).toEqual([3, 3]);
    const loose = await addPhoto(null);
    await db.delete(media).where(eq(media.id, loose));
    expect([await versionOf(from.id), await versionOf(to.id)]).toEqual([3, 3]);
  });

  it('leaves the version alone for the rooms of a tour import', async () => {
    const house = await newHouse();
    const roomId = await addPhoto(house.id, 'processing');
    const roomPack = { kind: 'panorama', contentType: 'application/vnd.uplink.room-pack' } as const;
    await db.update(media).set(roomPack).where(eq(media.id, roomId));
    await db.update(media).set({ status: 'ready' }).where(eq(media.id, roomId));
    await db.delete(media).where(eq(media.id, roomId));
    expect(await versionOf(house.id)).toBe(1);
  });

  it('makes a save over the version read before a photo changed a conflict', async () => {
    const house = await newHouse();
    await addPhoto(house.id);
    await expect(
      useCases.updateListing(as(AGENT), { id: house.id, version: 1, listing: houseIn('late') }),
    ).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
  });
});

describe('photos and the owner agreement', () => {
  it('shows ready photos in their order and leaves out the rest', async () => {
    const house = await newHouse();
    const second = await addPhoto(house.id);
    const first = await addPhoto(house.id);
    await addPhoto(house.id, 'processing');
    await db.update(media).set({ sortOrder: 1 }).where(eq(media.id, second));
    const view = await useCases.getListing(as(AGENT), house.id);
    expect(view.listing.photoIds).toEqual([first, second]);
    expect(view.photos.map(({ id }) => id)).toEqual([first, second]);
    expect(view.photos[0]).toMatchObject({ width: 1200, height: 900 });
  });

  it('refuses to delete the file of a signed agreement while a house names it', async () => {
    const house = await newHouse();
    const [document] = await db
      .insert(media)
      .values({ kind: 'document', storageKey: `agreements/${uniqueWord()}.pdf`, status: 'ready' })
      .returning({ id: media.id });
    const documentId = document?.id ?? '';
    await db
      .update(listings)
      .set({ ownerAgreementMediaId: documentId })
      .where(eq(listings.id, house.id));
    expect(await sqlStateOf(db.delete(media).where(eq(media.id, documentId)))).toBe('23001');
    const view = await useCases.getListing(as(AGENT), house.id);
    expect(view.listing.ownerAgreementMediaId).toBe(documentId);
  });

  it('drops the photos of a house that is deleted for good', async () => {
    const house = await newHouse();
    const photoId = await addPhoto(house.id);
    await db.delete(listings).where(eq(listings.id, house.id));
    const left = await db.execute(sql`select 1 from media where id = ${photoId}`);
    expect(left.rows).toEqual([]);
  });
});
