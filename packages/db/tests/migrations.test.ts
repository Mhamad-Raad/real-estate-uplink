import { eq, sql } from 'drizzle-orm';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { createDatabase } from '../src/client.ts';
import { migrateDatabase } from '../src/migrate.ts';
import {
  areas,
  auditLog,
  listingPrices,
  listings,
  media,
  staff,
  submissions,
} from '../src/schema/index.ts';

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
        'backup_runs',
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
        'tour_import_rooms',
        'tour_imports',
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
    expect(byName.get('listings_public_map_idx')).toContain('((public_location)::geometry)');
    for (const name of ['map', 'filters', 'newest', 'price']) {
      expect(byName.get(`listings_public_${name}_idx`)).toMatch(
        /published.*reserved.*sold.*rented/,
      );
    }
    expect(byName.get('events_listing_id_created_at_index')).toContain('(listing_id, created_at)');
    expect(byName.get('events_once_per_hour_idx')).toContain('UNIQUE');
  });

  it('names columns as the plan does', async () => {
    const columns = await names(
      "select table_name || '.' || column_name as name from information_schema.columns where table_schema = 'public'",
    );
    expect(columns).toEqual(
      expect.arrayContaining([
        'listings.title_i18n',
        'listings.size_m2',
        'listings.land_m2',
        'listings.price_usd_cents',
        'areas.name_i18n',
        'tour_links.label_i18n',
        'submissions.size_m2',
      ]),
    );
    expect(columns.filter((name) => /_i_18n|_m_2|[A-Z]/.test(name))).toEqual([]);
  });

  it('does nothing when run again, also from two processes at once', async () => {
    await expect(Promise.all([migrateDatabase(url), migrateDatabase(url)])).resolves.toEqual([
      undefined,
      undefined,
    ]);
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
    const type = await db.execute<{ name: string }>(
      sql`select GeometryType(${areas.centroid}::geometry) as name from ${areas} where ${areas.id} = ${area?.id ?? ''}`,
    );
    expect(type.rows[0]?.name).toBe('POINT');
  });

  const newListing = async (code: string) => {
    const [author] = await db
      .insert(staff)
      .values({ name: 'Test', email: `${code}@example.com`, role: 'agent' })
      .returning({ id: staff.id });
    const [area] = await db
      .insert(areas)
      .values({ kind: 'city', nameI18n: { ckb: 'شار' } })
      .returning({ id: areas.id });
    const point = { lng: 45.43, lat: 35.56 };
    return {
      code,
      propertyType: 'house',
      deal: 'sale',
      payment: 'cash',
      currency: 'USD',
      officialPrice: 100_000_00,
      ourPrice: 95_000_00,
      priceUsdCents: 95_000_00,
      sizeM2: 200,
      furnished: false,
      areaId: area?.id ?? '',
      location: point,
      publicLocation: point,
      titleI18n: { ckb: 'خانوو' },
      descriptionI18n: { ckb: 'خانوویەک' },
      ownerName: 'Sample Owner',
      ownerPhone: '+9647500000998',
      createdBy: author?.id ?? '',
      updatedBy: author?.id ?? '',
    } as const;
  };

  it('backs up the price rules', async () => {
    const listing = await newListing('UPL-9001');
    for (const bad of [
      { officialPrice: 100_000_00, ourPrice: 120_000_00 },
      { officialPrice: 100_000_00, ourPrice: 0 },
      { officialPrice: -5, ourPrice: -10 },
      { deposit: -1 },
    ]) {
      await expect(db.insert(listings).values({ ...listing, ...bad })).rejects.toThrow();
    }
    await db.insert(listings).values(listing);
    const saved = await db.select().from(listings).where(eq(listings.code, 'UPL-9001'));
    expect(saved[0]?.ourPrice).toBe(95_000_00);
  });

  it('keeps the deal, payment and terms columns in agreement', async () => {
    const listing = await newListing('UPL-9005');
    const plan = { downPayment: 10_000_00, monthlyPayment: 1_000_00, installmentMonths: 120 };
    for (const bad of [
      { deal: 'rent' },
      { deal: 'rent', payment: null },
      { rentPeriod: 'monthly' },
      { payment: 'installments' },
      { payment: 'installments', ...plan, installmentMonths: 0 },
      { payment: 'installments', ...plan, installmentMonths: 361 },
      { ...plan },
      { deposit: 500_00 },
    ] as const) {
      await expect(db.insert(listings).values({ ...listing, ...bad })).rejects.toThrow();
    }
    const rent = { deal: 'rent', payment: null, rentPeriod: 'yearly', deposit: 500_00 } as const;
    await expect(
      db.insert(listings).values({ ...listing, code: 'UPL-9006', ...rent }),
    ).resolves.toBeDefined();
    await expect(
      db.insert(listings).values({ ...listing, payment: 'installments', ...plan }),
    ).resolves.toBeDefined();
  });

  it('keeps a Featured place whole', async () => {
    const listing = await newListing('UPL-9007');
    await expect(
      db.insert(listings).values({ ...listing, featuredUntil: new Date() }),
    ).rejects.toThrow();
    await expect(db.insert(listings).values({ ...listing, featuredRank: 1 })).rejects.toThrow();
  });

  it('shows the exact point of a house whose place is shown', async () => {
    const listing = await newListing('UPL-9003');
    const elsewhere = { lng: 45.4, lat: 35.5 };
    await expect(
      db.insert(listings).values({ ...listing, publicLocation: elsewhere }),
    ).rejects.toThrow();
    await expect(
      db.insert(listings).values({
        ...listing,
        locationPrecision: 'approximate',
        publicLocation: elsewhere,
      }),
    ).resolves.toBeDefined();
  });

  it('keeps a price history row on one basis', async () => {
    const listing = await newListing('UPL-9008');
    const [house] = await db.insert(listings).values(listing).returning({ id: listings.id });
    const row = {
      listingId: house?.id ?? '',
      field: 'installment_months',
      newValue: 12,
      currency: 'USD',
      changedBy: listing.createdBy,
    } as const;
    await expect(db.insert(listingPrices).values({ ...row, deal: 'rent' })).rejects.toThrow();
    await expect(
      db.insert(listingPrices).values({ ...row, deal: 'sale', rentPeriod: 'monthly' }),
    ).rejects.toThrow();
    await expect(db.insert(listingPrices).values({ ...row, deal: 'sale' })).resolves.toBeDefined();
  });

  it('keeps owner documents and submission media private', async () => {
    const [house] = await db
      .insert(listings)
      .values(await newListing('UPL-9004'))
      .returning({ id: listings.id });
    const [submission] = await db
      .insert(submissions)
      .values({
        reference: 'SUB-9001',
        ownerName: 'Sample Owner',
        ownerPhone: '+9647500000999',
        propertyType: 'house',
        deal: 'sale',
        locale: 'ckb',
        consentAt: new Date(),
        installId: 'test-install',
      })
      .returning({ id: submissions.id });
    const listingId = house?.id ?? '';
    const file = (key: string) => ({ storageKey: `tests/${key}`, kind: 'photo' as const });
    await expect(
      db.insert(media).values({ ...file('deed'), kind: 'document', listingId, isPrivate: false }),
    ).rejects.toThrow();
    await expect(
      db
        .insert(media)
        .values({ ...file('sent'), submissionId: submission?.id ?? '', isPrivate: false }),
    ).rejects.toThrow();
    const [deed, photo] = await db
      .insert(media)
      .values([
        { ...file('deed-ok'), kind: 'document', listingId },
        { ...file('photo-ok'), listingId, isPrivate: false },
      ])
      .returning({ isPrivate: media.isPrivate });
    expect([deed?.isPrivate, photo?.isPrivate]).toEqual([true, false]);
  });

  it('keeps phones in E.164', async () => {
    const listing = await newListing('UPL-9002');
    await expect(
      db.insert(listings).values({ ...listing, ownerPhone: '0750 123 4567' }),
    ).rejects.toThrow();
    await expect(
      db.insert(listings).values({ ...listing, ownerPhone: '+9647501234567' }),
    ).resolves.toBeDefined();
  });

  it('never changes or removes audit rows', async () => {
    await db.insert(auditLog).values({
      action: 'setting.update',
      entity: 'setting',
      entityId: 'usdToIqd',
      after: { value: 1320 },
    });
    await expect(db.update(auditLog).set({ action: 'setting.hide' })).rejects.toThrow();
    await expect(db.delete(auditLog)).rejects.toThrow();
    await expect(db.execute(sql`truncate ${auditLog}`)).rejects.toThrow();
  });
});
