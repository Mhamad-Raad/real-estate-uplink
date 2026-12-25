import { randomUUID } from 'node:crypto';
import { listings, media } from '@uplink/db';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { as, houseIn, listingDatabase, uniqueWord } from '../support/listing-database.ts';
import { ADMIN, AGENT } from '../support/route-database.ts';

const database = await listingDatabase('listing_lifecycle');
const { db, useCases, addPhoto, versionOf } = database;
afterAll(database.close);

const rowOf = async (id: string) => {
  const [row] = await db.select().from(listings).where(eq(listings.id, id));
  if (row === undefined) throw new Error(`No house ${id}`);
  return row;
};

type Readiness = { readonly photos?: number; readonly agreement?: 'ready' | 'processing' };

/** A house in review with its files; by default everything publishing asks for. */
const inReview = async ({ photos = 5, agreement = 'ready' }: Readiness = {}) => {
  const { id } = await useCases.createListing(as(AGENT), houseIn(uniqueWord()));
  const photoIds: string[] = [];
  for (let added = 0; added < photos; added += 1) photoIds.push(await addPhoto(id));
  const [document] = await db
    .insert(media)
    .values({ kind: 'document', storageKey: `agreements/${randomUUID()}.pdf`, status: agreement })
    .returning({ id: media.id });
  if (document === undefined) throw new Error('No document row');
  await db.update(listings).set({ ownerAgreementMediaId: document.id }).where(eq(listings.id, id));
  const version = await versionOf(id);
  const house = await useCases.changeListingStatus(as(AGENT), {
    id,
    version,
    status: 'in_review',
  });
  return { id, version: house.version, photoIds };
};

const publish = (id: string, version: number) =>
  useCases.changeListingStatus(as(ADMIN), { id, version, status: 'published' });

describe('a house from review to sold, in Postgres', () => {
  it('stores when it was published and closed, and frees its Featured place when sold', async () => {
    const { id, version } = await inReview();
    const published = await publish(id, version);
    expect(published.publishedAt).toBeInstanceOf(Date);
    expect(await rowOf(id)).toMatchObject({
      status: 'published',
      publishedAt: published.publishedAt,
      closedAt: null,
    });
    const until = new Date(Date.now() + 7 * 86_400_000);
    const featured = await useCases.featureListing(as(ADMIN), {
      id,
      version: published.version,
      featured: { until: until.toISOString(), rank: 3 },
    });
    expect(await rowOf(id)).toMatchObject({ featuredUntil: until, featuredRank: 3 });
    const sold = await useCases.changeListingStatus(as(AGENT), {
      id,
      version: featured.version,
      status: 'sold',
    });
    expect(sold.closedAt).toBeInstanceOf(Date);
    expect(await rowOf(id)).toMatchObject({
      status: 'sold',
      publishedAt: published.publishedAt,
      closedAt: sold.closedAt,
      featuredUntil: null,
      featuredRank: null,
      version: featured.version + 1,
    });
    expect((await useCases.getListing(as(AGENT), id)).listing).toEqual(sold);
  });

  it.each([
    ['four photos', { photos: 4 }, ['photos']],
    ['an agreement that is not ready', { agreement: 'processing' }, ['owner_agreement']],
  ] as const)('refuses to publish with %s', async (_, readiness, missing) => {
    const { id, version } = await inReview(readiness);
    await expect(publish(id, version)).rejects.toMatchObject({
      code: 'LISTING_STATUS_INVALID',
      details: { missing },
    });
    expect(await rowOf(id)).toMatchObject({ status: 'in_review', publishedAt: null, version });
  });

  it('does not count a private photo', async () => {
    const { id, photoIds } = await inReview();
    await db
      .update(media)
      .set({ isPrivate: true })
      .where(eq(media.id, photoIds[0] ?? ''));
    await expect(publish(id, await versionOf(id))).rejects.toMatchObject({
      details: { missing: ['photos'] },
    });
  });

  it('refuses a publish over the version read before a photo was deleted', async () => {
    const { id, version, photoIds } = await inReview({ photos: 6 });
    await db.delete(media).where(eq(media.id, photoIds[0] ?? ''));
    await expect(publish(id, version)).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
    expect((await rowOf(id)).status).toBe('in_review');
  });
});
