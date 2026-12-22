import { eq, sql } from 'drizzle-orm';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { createDatabase } from '../src/client.ts';
import { migrateDatabase } from '../src/migrate.ts';
import { areas, listings, staff } from '../src/schema/index.ts';

const url = inject('databaseUrl');
const { db, close } = createDatabase({
  url,
  maxConnections: 2,
  applicationName: 'uplink-db-test',
  onConnectionError: (error) => {
    throw error;
  },
});

afterAll(close);

const names = async (query: string) => {
  const result = await db.execute<{ name: string }>(sql.raw(query));
  return result.rows.map((row) => row.name);
};

describe('migrations', () => {
  it('installs PostGIS and pg_trgm', async () => {
    const extensions = await names('select extname as name from pg_extension');
    expect(extensions).toEqual(expect.arrayContaining(['postgis', 'pg_trgm']));
  });

  it('creates every table of the data model', async () => {
    const tables = await names(
      "select table_name as name from information_schema.tables where table_schema = 'public'",
    );
    expect(tables).toEqual(
      expect.arrayContaining([
        'areas',
        'audit_log',
        'events',
        'home_sections',
        'idempotency_keys',
        'leads',
        'listing_prices',
        'listing_scores',
        'listings',
        'media',
        'rate_limits',
        'settings',
        'staff',
        'staff_accounts',
        'staff_sessions',
        'staff_two_factors',
        'staff_verifications',
        'submissions',
        'tour_hotspots',
        'tour_links',
        'tour_scenes',
        'tours',
      ]),
    );
  });

  it('creates the search, map and filter indexes', async () => {
    const indexes = await db.execute<{ name: string; definition: string }>(
      sql`select indexname as name, indexdef as definition from pg_indexes where schemaname = 'public'`,
    );
    const byName = new Map(indexes.rows.map((row) => [row.name, row.definition]));
    expect(byName.get('listings_location_gist_idx')).toContain('USING gist (location)');
    expect(byName.get('listings_search_text_trgm_idx')).toContain('gin_trgm_ops');
    expect(byName.get('areas_search_text_trgm_idx')).toContain('gin_trgm_ops');
    expect(byName.get('listings_published_filters_idx')).toContain("'published'");
    expect(byName.get('events_listing_id_created_at_index')).toContain('(listing_id, created_at)');
    expect(byName.get('events_once_per_hour_idx')).toContain('UNIQUE');
  });

  it('does nothing when run again', async () => {
    await expect(migrateDatabase(url)).resolves.toBeUndefined();
  });
});

describe('schema', () => {
  it('stores and reads a location as a geography point', async () => {
    const [area] = await db
      .insert(areas)
      .values({
        kind: 'city',
        nameI18n: { ckb: 'سلێمانی', en: 'Slemani' },
        centroid: { lng: 45.4329, lat: 35.5613 },
      })
      .returning();
    expect(area?.centroid).toEqual({ lng: 45.4329, lat: 35.5613 });
    const [type] = await names(
      `select GeometryType(centroid::geometry) as name from areas where id = '${String(area?.id)}'`,
    );
    expect(type).toBe('POINT');
  });

  it('refuses a price through us above the official price', async () => {
    const [author] = await db
      .insert(staff)
      .values({ name: 'Test', email: 'prices@example.com', role: 'agent' })
      .returning({ id: staff.id });
    const listing = {
      code: 'UPL-9001',
      propertyType: 'house',
      deal: 'sale',
      currency: 'USD',
      titleI18n: { ckb: 'خانوو' },
      createdBy: author?.id ?? '',
    } as const;
    await expect(
      db.insert(listings).values({ ...listing, officialPrice: 100_000_00, ourPrice: 120_000_00 }),
    ).rejects.toThrow();
    await db
      .insert(listings)
      .values({ ...listing, officialPrice: 100_000_00, ourPrice: 95_000_00 });
    const saved = await db.select().from(listings).where(eq(listings.code, 'UPL-9001'));
    expect(saved[0]?.ourPrice).toBe(95_000_00);
  });
});
