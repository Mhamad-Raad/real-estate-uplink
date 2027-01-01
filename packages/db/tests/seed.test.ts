import { approximatePoint } from '@uplink/contracts';
import { createSamples } from '@uplink/contracts/samples';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { createDatabase } from '../src/client.ts';
import {
  leads,
  listings,
  media,
  staff,
  submissions,
  tourLinks,
  tours,
  tourScenes,
} from '../src/schema/index.ts';
import { createScratchDatabase } from '../src/testing.ts';
import { SAMPLE_PHONE, seedSamples } from '../src/seed/seed.ts';

const { db, close } = createDatabase({
  url: inject('databaseUrl'),
  maxConnections: 2,
  applicationName: 'uplink-seed-test',
  onConnectionError: (error) => {
    throw error;
  },
});
const samples = createSamples();

beforeAll(async () => {
  await seedSamples(db, samples);
});
afterAll(close);

const countOf = async (table: Parameters<typeof db.$count>[0]) => db.$count(table);
/** Other test files add files of their own to this database, at the same time. */
const sampleFiles = async () =>
  db.$count(
    media,
    inArray(
      media.listingId,
      samples.listings.map(({ id }) => id),
    ),
  );
const sampleCount = async (table: typeof listings | typeof leads | typeof submissions) =>
  db.$count(table, eq(table.isSample, true));

describe('seedSamples', () => {
  it('writes every sample, marked as a sample', async () => {
    expect(await sampleCount(listings)).toBe(samples.listings.length);
    expect(await sampleCount(leads)).toBe(samples.leads.length);
    expect(await sampleCount(submissions)).toBe(samples.submissions.length);
    expect(await db.$count(staff, eq(staff.isSample, true))).toBe(samples.team.length);
    expect(await countOf(tours)).toBe(samples.tours.length);
  });

  it('adds nothing and keeps changes when run again', async () => {
    const [first] = samples.listings;
    if (first === undefined) throw new Error('The samples have listings.');
    await db
      .update(listings)
      .set({ internalNotes: 'Changed by staff' })
      .where(eq(listings.id, first.id));
    const before = await Promise.all([sampleFiles(), countOf(tourLinks), countOf(tourScenes)]);
    expect(before[0]).toBeGreaterThan(0);
    await seedSamples(db, createSamples());
    expect(await Promise.all([sampleFiles(), countOf(tourLinks), countOf(tourScenes)])).toEqual(
      before,
    );
    const [row] = await db.select().from(listings).where(eq(listings.id, first.id));
    expect(row?.internalNotes).toBe('Changed by staff');
  });

  it('leaves the tour staff made of a sample house alone when run again', async () => {
    const { ownerUrl } = await createScratchDatabase(inject('databaseUrl'), 'seed_again');
    const scratch = createDatabase({
      url: ownerUrl,
      maxConnections: 1,
      applicationName: 'uplink-seed-again-test',
      onConnectionError: () => undefined,
    });
    try {
      await seedSamples(scratch.db, samples);
      const [saved, replaced] = samples.tours;
      if (saved === undefined || replaced === undefined) throw new Error('Two sample tours.');
      // A save writes the rooms anew, under ids of their own.
      const rooms = await scratch.db
        .select()
        .from(tourScenes)
        .where(eq(tourScenes.tourId, saved.id));
      await scratch.db.delete(tourScenes).where(eq(tourScenes.tourId, saved.id));
      const own = rooms.map(({ key, mediaId, nameI18n }) => ({
        tourId: saved.id,
        key,
        mediaId,
        nameI18n,
      }));
      await scratch.db.insert(tourScenes).values(own);
      // An imported tour has an id of its own.
      await scratch.db.delete(tours).where(eq(tours.id, replaced.id));
      await scratch.db
        .delete(media)
        .where(and(eq(media.listingId, replaced.listingId), eq(media.kind, 'panorama')));
      await scratch.db.insert(tours).values({ listingId: replaced.listingId });
      const state = async () => ({
        tours: await scratch.db.select().from(tours).orderBy(tours.id),
        scenes: await scratch.db.select().from(tourScenes).orderBy(tourScenes.id),
        links: await scratch.db.select().from(tourLinks).orderBy(tourLinks.id),
        files: await scratch.db.select({ id: media.id }).from(media).orderBy(media.id),
      });
      const before = await state();
      await seedSamples(scratch.db, samples);
      expect(await state()).toEqual(before);
    } finally {
      await scratch.close();
    }
  });

  it('keeps every sample phone in the fake range', async () => {
    const phones = await db.execute<{ phone: string }>(sql`
      select owner_phone as phone from listings where is_sample and owner_phone is not null
      union all select phone from leads where is_sample and phone is not null
      union all select owner_phone from submissions where is_sample`);
    expect(phones.rows.length).toBeGreaterThan(0);
    expect(phones.rows.filter(({ phone }) => !SAMPLE_PHONE.test(phone))).toEqual([]);
  });

  it('stores the snapped point for houses whose place is hidden', async () => {
    const hidden = samples.listings.find(
      ({ locationPrecision }) => locationPrecision === 'approximate',
    );
    if (hidden === undefined) throw new Error('The samples have a hidden location.');
    const [row] = await db.select().from(listings).where(eq(listings.id, hidden.id));
    const snapped = approximatePoint(hidden.location);
    expect(row?.publicLocation).toEqual({ lng: snapped.lng, lat: snapped.lat });
    expect(row?.searchText).not.toBe('');
  });

  it('links every tour to its start scene', async () => {
    const rows = await db.select({ start: tours.startSceneId }).from(tours);
    expect(rows.every(({ start }) => start !== null)).toBe(true);
  });

  it('publishes a copy of each published tour, with the images its rooms have', async () => {
    const rows = await db.select().from(tours).where(eq(tours.status, 'published'));
    expect(rows).toHaveLength(samples.tours.filter((tour) => tour.status === 'published').length);
    for (const { published, publishedVersion, version } of rows) {
      expect(publishedVersion).toBe(version);
      const [scene] = published?.scenes ?? [];
      const [file] = await db
        .select()
        .from(media)
        .where(eq(media.id, scene?.mediaId ?? ''));
      expect(file?.tiles).toEqual(scene?.tiles);
      expect(file?.variants?.[0]?.key).toBe(scene?.baseKey);
    }
  });

  it('moves the code sequences past the sample codes', async () => {
    const next = await db.execute<{ value: string }>(
      sql`select nextval('listing_code_seq') as value`,
    );
    const highest = Math.max(...samples.listings.map(({ code }) => Number(code.slice(4))));
    expect(Number(next.rows[0]?.value)).toBeGreaterThan(highest);
  });
});
