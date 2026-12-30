import type { Database } from '@uplink/db';
import { sampleAreaId, SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { type SQLWrapper, sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import type {
  PublicHouseFilter,
  PublicPosition,
} from '../../src/modules/listings/application/public-read-ports.ts';
import {
  publicPageQuery,
  publicPinsQuery,
  similarQuery,
} from '../../src/modules/listings/infrastructure/drizzle-public-houses.ts';
import type { Executor } from '../../src/shared/infrastructure/drizzle-transactions.ts';
import { seededDatabase } from '../support/seeded-database.ts';

// The plans Postgres picks by itself on 5,000 houses, a few years of growth: nothing is turned off.

/** Copies of one sample house and its cover, spread over time, price, two areas and the map. */
const addManyHouses = async (owner: Database) => {
  await owner.execute(sql`
    insert into listings
    select (jsonb_populate_record(sample, jsonb_build_object(
      'id', uuidv7(), 'code', 'UPL-' || (100000 + n), 'owner_agreement_media_id', null,
      'status', case when n % 5 = 0 then 'draft' else 'published' end,
      'area_id', case when n % 2 = 0 then ${sampleAreaId('sarchnar')}::text else ${sampleAreaId('ankawa')}::text end,
      'published_at', sample.published_at - n * interval '1 hour',
      'price_usd_cents', 5000000 + (n * 7919) % 40000000,
      'location_precision', 'exact',
      'location', format('SRID=4326;POINT(%s %s)', 45.3 + (n % 71) * 0.003, 35.5 + (n % 73) * 0.002),
      'public_location', format('SRID=4326;POINT(%s %s)', 45.3 + (n % 71) * 0.003, 35.5 + (n % 73) * 0.002)
    ))).*
    from generate_series(1, 5000) n, listings sample where sample.code = 'UPL-0001'`);
  await owner.execute(sql`
    insert into media (listing_id, kind, storage_key, status, width, height, variants, is_private)
    select id, 'photo', 'many/' || code, 'ready', 1200, 900,
      '[{"width": 600, "key": "samples/photos/x.jpg"}]'::jsonb, false
    from listings where code >= 'UPL-100000'`);
  await owner.execute(sql`analyze listings, media, areas`);
};

const { db, close } = await seededDatabase('public_listings_plans', addManyHouses);
afterAll(close);

const inSlemani: PublicHouseFilter = {
  cityId: sampleAreaId('slemani'),
  words: [],
  installments: null,
};

const planOf = (query: (tx: Executor) => SQLWrapper) =>
  db.transaction(async (tx) => {
    const result = await tx.execute<{ 'QUERY PLAN': string }>(sql`explain ${query(tx)}`);
    return result.rows.map((row) => row['QUERY PLAN']).join('\n');
  });

const page = (
  sort: Parameters<typeof publicPageQuery>[2],
  filter: Partial<PublicHouseFilter> = {},
  after: PublicPosition | null = null,
) => planOf((tx) => publicPageQuery(tx, { ...inSlemani, ...filter }, sort, { after, limit: 20 }));

describe('the public queries on many houses', () => {
  it('read the newest houses in index order, without sorting', async () => {
    const plan = await page('newest');
    expect(plan).toContain('listings_public_newest_idx');
    expect(plan).not.toMatch(/\bSort\b/);
  });

  it('start a later page from its place in the index', async () => {
    const publishedAt = (SAMPLE_EPOCH.getTime() - 90 * 86_400_000) * 1000;
    const plan = await page('newest', {}, { sortValue: null, publishedAt, code: 'UPL-0003' });
    expect(plan).toContain('listings_public_newest_idx');
    expect(plan).toMatch(/Index Cond: .*published_at <=/);
    expect(plan).not.toMatch(/\bSort\b/);
  });

  it.each(['price_asc', 'price_desc'] as const)('read %s from the price index', async (sort) => {
    expect(await page(sort)).toContain('listings_public_price_idx');
  });

  it('find a small map box through the index on the public point', async () => {
    const bbox = { west: 45.39, south: 35.57, east: 45.394, north: 35.574 };
    const plan = await planOf((tx) => publicPinsQuery(tx, { ...inSlemani, bbox }, 'newest', 2_000));
    expect(plan).toContain('listings_public_map_idx');
    expect(plan).not.toMatch(/Seq Scan on listings/);
  });

  it('never scan every house for a word nobody uses', async () => {
    expect(await page('newest', { words: ['nobody'] })).not.toMatch(/Seq Scan on listings/);
  });

  it('never scan every house for the similar ones', async () => {
    const plan = await planOf((tx) =>
      similarQuery(
        tx,
        {
          id: sampleAreaId('sarchnar'),
          cityId: inSlemani.cityId,
          propertyType: 'house',
          price: { currency: 'USD', official: 2, ours: 1, terms: { kind: 'cash' } },
          priceUsdCents: 10_000_000,
        },
        { otherTypeWeight: 2, limit: 6 },
      ),
    );
    expect(plan).not.toMatch(/Seq Scan on listings/);
  });
});
