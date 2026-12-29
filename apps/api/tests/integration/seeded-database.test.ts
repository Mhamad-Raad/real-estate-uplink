import { createScratchDatabase, seedSamples } from '@uplink/db/testing';
import { createDatabase } from '@uplink/db';
import { pageSchema, staffListingSchema } from '@uplink/contracts';
import { createSamples, samplePhotoFile } from '@uplink/contracts/samples';
import { listings } from '@uplink/db';
import { sql } from 'drizzle-orm';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { listingPageQuery } from '../../src/modules/listings/infrastructure/drizzle-listing-search.ts';
import { hasWord } from '../../src/modules/listings/infrastructure/listing-search-filters.ts';
import { createApp, createUseCases } from '../../src/app.ts';
import { connectDatabase } from '../../src/shared/infrastructure/database.ts';
import { TEST_ADDRESSES, TEST_LIMITS } from '../support/in-memory-app.ts';
import { inMemoryMedia } from '../support/media-use-cases.ts';
import { memoryLogger } from '../support/logger.ts';
import { inMemoryAuth } from '../support/in-memory-auth-app.ts';

const OWNER_ID = '00000000-0000-7000-8000-0000000002f1';

const urls = await createScratchDatabase(inject('ownerUrl'), 'seeded_database');
const samples = createSamples();
const owner = createDatabase({
  url: urls.ownerUrl,
  maxConnections: 1,
  applicationName: 'uplink-seed-test',
  onConnectionError: () => undefined,
});
await seedSamples(owner.db, samples);
await owner.close();

const { db, close } = connectDatabase(
  { DATABASE_URL: urls.appUrl, DATABASE_POOL_MAX: 2 },
  'api',
  memoryLogger().logger,
);
afterAll(close);

const app = createApp({
  env: { NODE_ENV: 'test', ...TEST_LIMITS, CORS_ORIGINS: [], ...TEST_ADDRESSES },
  logger: memoryLogger().logger,
  socketAddress: () => '203.0.113.7',
  checkReadiness: () => Promise.resolve({ ready: true, components: [] }),
  useCases: createUseCases(db, { now: () => new Date() }, inMemoryMedia().useCases),
  auth: inMemoryAuth().useCases,
  rateLimiter: () => Promise.resolve(),
  resolveActor: (c) =>
    Promise.resolve(
      c.req.header('X-Test-Staff') === 'owner' ? { id: OWNER_ID, role: 'owner' } : null,
    ),
});

describe('a seeded database', () => {
  it('serves the sample app config', async () => {
    const res = await app.request('/v1/public/app-config');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(samples.appConfig);
  });

  it('serves the sample houses to staff as the samples describe them', async () => {
    const res = await app.request('/v1/staff/listings?limit=50', {
      headers: { 'X-Test-Staff': 'owner' },
    });
    expect(res.status).toBe(200);
    const page = pageSchema(staffListingSchema).parse(await res.json());
    expect(page.items.length).toBeGreaterThan(0);
    for (const listing of page.items) {
      const sample = samples.listings.find(({ id }) => id === listing.id);
      expect(sample).toBeDefined();
      expect(listing.photos.flatMap(({ variants }) => variants.map(({ url }) => url))).toSatisfy(
        (urls: string[]) => urls.every((url) => samplePhotoFile(url) !== undefined),
      );
      // The seed adds photos after each house, so the media trigger moved its version on.
      expect({ ...listing, version: sample?.version, updatedAt: sample?.updatedAt }).toEqual(
        sample,
      );
    }
  });

  it.each([
    ['every house', {}, 'desc', 'listings_staff_updated_idx'],
    ['every house, oldest first', {}, 'asc', 'listings_staff_updated_idx'],
    ['one status', { status: 'published' }, 'desc', 'listings_staff_status_updated_idx'],
  ] as const)('reads %s in index order, without sorting', async (_, filter, order, indexName) => {
    const plan = await db.transaction(async (tx) => {
      // Sorting is only made expensive, so a plan still sorts when no index has the order.
      await tx.execute(sql`set local enable_seqscan = off`);
      await tx.execute(sql`set local enable_sort = off`);
      await tx.execute(sql`set local enable_incremental_sort = off`);
      const words = { ...filter, words: [] };
      const slice = { after: null, limit: 25 };
      const scope = { kind: 'all' } as const;
      const query = listingPageQuery(tx, words, { by: 'updated', order }, scope, slice);
      const result = await tx.execute<{ 'QUERY PLAN': string }>(sql`explain ${query}`);
      return result.rows.map((row) => row['QUERY PLAN']).join('\n');
    });
    expect(plan).toContain(indexName);
    expect(plan).not.toMatch(/\bSort\b/);
  });

  it('lets the staff word search use the trigram and area indexes', async () => {
    const plan = await db.transaction(async (tx) => {
      // Sample data is small enough that a scan (or the staff list indexes) wins; this asks
      // whether the word condition itself can be served by indexes, as it is on many houses.
      await tx.execute(sql`set local enable_seqscan = off`);
      const query = tx.select({ id: listings.id }).from(listings).where(hasWord(tx, 'sarchnar'));
      const result = await tx.execute<{ 'QUERY PLAN': string }>(sql`explain ${query}`);
      return result.rows.map((row) => row['QUERY PLAN']).join('\n');
    });
    expect(plan).toContain('listings_search_text_trgm_idx');
    expect(plan).toContain('listings_area_id_index');
    expect(plan).toContain('areas_search_text_trgm_idx');
    expect(plan).not.toMatch(/Seq Scan on listings/);
  });
});
